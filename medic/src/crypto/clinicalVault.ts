import {
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
} from 'node:crypto';
import { decryptAEAD, encryptAEAD } from './aeadCrypto';
import {
  ClinicalKeyManager,
  KeyLifecycleError,
  getSharedKeyManager,
} from './keyManager';

export type SealedClinicalExport = {
  version: 1;
  algorithm: 'x25519-hkdf-sha256-aes-256-gcm';
  recipientKeyId: string;
  ephemeralPublicKeyPem: string;
  patientId: string;
  purpose: string;
  aad: string;
  ciphertext: string;
  iv: string;
  authTag: string;
  sealedAt: string;
};

function deriveContentKeyHex(
  sharedSecret: Buffer,
  ephemeralPublicKeyPem: string,
  recipientKeyId: string,
  patientId: string,
): string {
  const salt = createHash('sha256').update(ephemeralPublicKeyPem).digest();
  const info = Buffer.from(
    `aegismed-clinical-export:v1:${recipientKeyId}:${patientId}`,
    'utf8',
  );
  const derived = hkdfSync('sha256', sharedSecret, salt, info, 32);
  return Buffer.from(derived).toString('hex');
}

function buildExportAad(
  patientId: string,
  recipientKeyId: string,
  purpose: string,
): string {
  return `patient=${patientId}|keyId=${recipientKeyId}|purpose=${purpose}`;
}

export function sealClinicalExport(
  plaintext: string,
  options: {
    patientId: string;
    purpose?: string;
    recipientKeyId?: string;
    keyManager?: ClinicalKeyManager;
  },
): SealedClinicalExport {
  const keyManager = options.keyManager ?? getSharedKeyManager();
  const purpose = options.purpose?.trim() || 'clinical-referral-export';
  const recipientKey = options.recipientKeyId
    ? keyManager.getKeyMetadata(options.recipientKeyId)
    : keyManager.ensureActiveKey('x25519', 'clinical-export');

  if (!recipientKey) {
    throw new KeyLifecycleError(
      'KEY_NOT_FOUND',
      `Recipient key '${options.recipientKeyId}' was not found.`,
    );
  }
  if (recipientKey.algorithm !== 'x25519') {
    throw new KeyLifecycleError(
      'ALGORITHM_MISMATCH',
      `Key '${recipientKey.keyId}' uses ${recipientKey.algorithm}, expected x25519.`,
    );
  }
  if (recipientKey.status === 'revoked') {
    throw new KeyLifecycleError(
      'KEY_REVOKED',
      `Recipient key '${recipientKey.keyId}' has been revoked.`,
    );
  }
  if (recipientKey.status === 'rotated') {
    throw new KeyLifecycleError(
      'KEY_ROTATED',
      `Recipient key '${recipientKey.keyId}' has been rotated; use the active key for new exports.`,
    );
  }

  const ephemeral = generateKeyPairSync('x25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const sharedSecret = diffieHellman({
    privateKey: createPrivateKey(ephemeral.privateKey),
    publicKey: createPublicKey(recipientKey.publicKeyPem),
  });

  const cekHex = deriveContentKeyHex(
    sharedSecret,
    ephemeral.publicKey,
    recipientKey.keyId,
    options.patientId,
  );
  const aad = buildExportAad(options.patientId, recipientKey.keyId, purpose);
  const encrypted = encryptAEAD(plaintext, cekHex, aad);

  return {
    version: 1,
    algorithm: 'x25519-hkdf-sha256-aes-256-gcm',
    recipientKeyId: recipientKey.keyId,
    ephemeralPublicKeyPem: ephemeral.publicKey,
    patientId: options.patientId,
    purpose,
    aad,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    authTag: encrypted.authTag,
    sealedAt: new Date().toISOString(),
  };
}

export function openClinicalExport(
  sealed: SealedClinicalExport,
  options?: { keyManager?: ClinicalKeyManager },
): string {
  const keyManager = options?.keyManager ?? getSharedKeyManager();
  const expectedAad = buildExportAad(
    sealed.patientId,
    sealed.recipientKeyId,
    sealed.purpose,
  );
  if (sealed.aad !== expectedAad) {
    throw new Error('Export AAD does not match patient and key context.');
  }

  const { privateKeyPem } = keyManager.unwrapPrivateKeyForOperation(
    sealed.recipientKeyId,
    'x25519',
    'decrypt',
  );

  const sharedSecret = diffieHellman({
    privateKey: createPrivateKey(privateKeyPem),
    publicKey: createPublicKey(sealed.ephemeralPublicKeyPem),
  });

  const cekHex = deriveContentKeyHex(
    sharedSecret,
    sealed.ephemeralPublicKeyPem,
    sealed.recipientKeyId,
    sealed.patientId,
  );

  return decryptAEAD(
    {
      ciphertext: sealed.ciphertext,
      iv: sealed.iv,
      authTag: sealed.authTag,
      aad: sealed.aad,
    },
    cekHex,
  );
}
