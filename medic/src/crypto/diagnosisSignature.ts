import { sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';
import {
  ClinicalKeyManager,
  getSharedKeyManager,
  type ManagedKeyStatus,
} from './keyManager';

const SIGNATURE_PREFIX = 'ed25519';
const SIGNATURE_VERSION = 'v1';
const DOMAIN_SEPARATOR = 'aegismed-diagnosis-signature:v1';

export type DiagnosisSignaturePayload = {
  diagnosisId: string;
  patientId: string;
  recordedAt: string;
  diseaseName: string;
  icdCode: string;
  matchPercentage: number;
  isRareDisease: boolean;
  prescribedDrug: string | null;
};

export type ParsedDiagnosisSignature = {
  algorithm: 'ed25519';
  version: 'v1';
  keyId: string;
  signedAt: string;
  signatureBase64Url: string;
};

export type SignatureVerificationResult =
  | {
      valid: true;
      status: 'VERIFIED';
      keyId: string;
      keyStatus: ManagedKeyStatus;
      signedAt: string;
      algorithm: 'ed25519';
    }
  | {
      valid: false;
      status:
        | 'NOT_SIGNED'
        | 'LEGACY_DEMO_SIGNATURE'
        | 'INVALID_FORMAT'
        | 'KEY_NOT_FOUND'
        | 'KEY_REVOKED'
        | 'SIGNATURE_MISMATCH';
      message: string;
      keyId?: string;
      signedAt?: string;
    };

function buildCanonicalMessage(
  payload: DiagnosisSignaturePayload,
  signedAt: string,
  keyId: string,
): Buffer {
  // Fixed key order guarantees deterministic serialization across callers.
  const canonicalJson = JSON.stringify({
    version: 1,
    keyId,
    diagnosisId: payload.diagnosisId,
    patientId: payload.patientId,
    recordedAt: payload.recordedAt,
    signedAt,
    diseaseName: payload.diseaseName,
    icdCode: payload.icdCode,
    matchPercentage: payload.matchPercentage,
    isRareDisease: payload.isRareDisease,
    prescribedDrug: payload.prescribedDrug ?? null,
  });

  return Buffer.from(`${DOMAIN_SEPARATOR}\0${canonicalJson}`, 'utf8');
}

export function parseDiagnosisSignature(
  rawSignature: string | null | undefined,
): ParsedDiagnosisSignature | null {
  if (!rawSignature || typeof rawSignature !== 'string') {
    return null;
  }

  // Format: ed25519:v1:<keyId>:<signedAtISO>:<base64urlSignature>
  // Note: ISO timestamps contain colons, so split carefully from both ends.
  const firstColon = rawSignature.indexOf(':');
  if (firstColon === -1) return null;
  const algorithm = rawSignature.slice(0, firstColon);
  if (algorithm !== SIGNATURE_PREFIX) return null;

  const secondColon = rawSignature.indexOf(':', firstColon + 1);
  if (secondColon === -1) return null;
  const version = rawSignature.slice(firstColon + 1, secondColon);
  if (version !== SIGNATURE_VERSION) return null;

  const thirdColon = rawSignature.indexOf(':', secondColon + 1);
  if (thirdColon === -1) return null;
  const keyId = rawSignature.slice(secondColon + 1, thirdColon);

  const lastColon = rawSignature.lastIndexOf(':');
  if (lastColon <= thirdColon) return null;

  const signedAt = rawSignature.slice(thirdColon + 1, lastColon);
  const signatureBase64Url = rawSignature.slice(lastColon + 1);

  if (!keyId || !signedAt || !signatureBase64Url) return null;
  if (Number.isNaN(Date.parse(signedAt))) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(signatureBase64Url)) return null;

  return {
    algorithm: 'ed25519',
    version: 'v1',
    keyId,
    signedAt,
    signatureBase64Url,
  };
}

export function signDiagnosisPayload(
  payload: DiagnosisSignaturePayload,
  options?: {
    keyManager?: ClinicalKeyManager;
    keyId?: string;
    signedAt?: Date;
  },
): {
  signature: string;
  keyId: string;
  signedAt: string;
  publicKeyPem: string;
} {
  const keyManager = options?.keyManager ?? getSharedKeyManager();
  const targetKey = options?.keyId
    ? keyManager.getKeyMetadata(options.keyId)
    : keyManager.ensureActiveKey('ed25519', 'diagnosis-signing');

  const keyId = options?.keyId ?? targetKey?.keyId;
  if (!keyId) {
    throw new Error('No signing key available.');
  }

  const { metadata, privateKeyPem } = keyManager.unwrapPrivateKeyForOperation(
    keyId,
    'ed25519',
    'sign',
  );

  const signedAt = (options?.signedAt ?? new Date()).toISOString();
  const message = buildCanonicalMessage(payload, signedAt, metadata.keyId);
  const signatureBytes = cryptoSign(null, message, privateKeyPem);
  const signatureBase64Url = signatureBytes.toString('base64url');

  return {
    signature: `${SIGNATURE_PREFIX}:${SIGNATURE_VERSION}:${metadata.keyId}:${signedAt}:${signatureBase64Url}`,
    keyId: metadata.keyId,
    signedAt,
    publicKeyPem: metadata.publicKeyPem,
  };
}

export function verifyDiagnosisSignature(
  payload: DiagnosisSignaturePayload,
  rawSignature: string | null | undefined,
  options?: {
    keyManager?: ClinicalKeyManager;
    publicKeyPem?: string;
    keyStatusOverride?: ManagedKeyStatus;
  },
): SignatureVerificationResult {
  if (!rawSignature) {
    return {
      valid: false,
      status: 'NOT_SIGNED',
      message: 'Diagnosis record does not have a digital signature.',
    };
  }

  if (rawSignature.startsWith('demo-hmac-sha256:')) {
    return {
      valid: false,
      status: 'LEGACY_DEMO_SIGNATURE',
      message: 'Legacy symmetric demo marker cannot be publicly verified.',
    };
  }

  const parsed = parseDiagnosisSignature(rawSignature);
  if (!parsed) {
    return {
      valid: false,
      status: 'INVALID_FORMAT',
      message: 'Digital signature format is invalid or malformed.',
    };
  }

  const keyManager = options?.keyManager ?? getSharedKeyManager();
  let publicKeyPem = options?.publicKeyPem;
  let keyStatus: ManagedKeyStatus = options?.keyStatusOverride ?? 'active';

  if (!publicKeyPem) {
    const metadata = keyManager.getKeyMetadata(parsed.keyId);
    if (!metadata) {
      return {
        valid: false,
        status: 'KEY_NOT_FOUND',
        keyId: parsed.keyId,
        signedAt: parsed.signedAt,
        message: `Public verification key '${parsed.keyId}' was not found.`,
      };
    }
    publicKeyPem = metadata.publicKeyPem;
    keyStatus = metadata.status;
  }

  if (keyStatus === 'revoked') {
    return {
      valid: false,
      status: 'KEY_REVOKED',
      keyId: parsed.keyId,
      signedAt: parsed.signedAt,
      message: `Signing key '${parsed.keyId}' has been revoked.`,
    };
  }

  try {
    const message = buildCanonicalMessage(payload, parsed.signedAt, parsed.keyId);
    const sigBytes = Buffer.from(parsed.signatureBase64Url, 'base64url');
    const isValid = cryptoVerify(null, message, publicKeyPem, sigBytes);

    if (!isValid) {
      return {
        valid: false,
        status: 'SIGNATURE_MISMATCH',
        keyId: parsed.keyId,
        signedAt: parsed.signedAt,
        message: 'Ed25519 signature verification failed; record or signature was altered.',
      };
    }

    return {
      valid: true,
      status: 'VERIFIED',
      keyId: parsed.keyId,
      keyStatus,
      signedAt: parsed.signedAt,
      algorithm: 'ed25519',
    };
  } catch {
    return {
      valid: false,
      status: 'SIGNATURE_MISMATCH',
      keyId: parsed.keyId,
      signedAt: parsed.signedAt,
      message: 'Ed25519 verification failed due to invalid key or signature encoding.',
    };
  }
}
