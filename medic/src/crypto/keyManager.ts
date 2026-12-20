import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import {
  decryptAEAD,
  encryptAEAD,
  type EncryptedAeadData,
} from './aeadCrypto';

export type ManagedKeyAlgorithm = 'ed25519' | 'x25519';
export type ManagedKeyStatus = 'active' | 'rotated' | 'revoked';

export type PublicKeyMetadata = {
  keyId: string;
  algorithm: ManagedKeyAlgorithm;
  publicKeyPem: string;
  status: ManagedKeyStatus;
  purpose: string;
  createdAt: string;
  rotatedAt?: string;
  revokedAt?: string;
  revocationReason?: string;
};

export type WrappedKeyEntry = PublicKeyMetadata & {
  wrappedPrivateKey: EncryptedAeadData;
};

export type KeyringSnapshot = {
  version: 1;
  updatedAt: string;
  entries: WrappedKeyEntry[];
};

export class KeyLifecycleError extends Error {
  readonly code:
    | 'KEY_NOT_FOUND'
    | 'KEY_REVOKED'
    | 'KEY_ROTATED'
    | 'NO_ACTIVE_KEY'
    | 'INVALID_WRAPPING_KEY'
    | 'ALGORITHM_MISMATCH';

  constructor(
    code:
      | 'KEY_NOT_FOUND'
      | 'KEY_REVOKED'
      | 'KEY_ROTATED'
      | 'NO_ACTIVE_KEY'
      | 'INVALID_WRAPPING_KEY'
      | 'ALGORITHM_MISMATCH',
    message: string,
  ) {
    super(message);
    this.name = 'KeyLifecycleError';
    this.code = code;
  }
}

function getWrappingKeyHex(overrideHex?: string): string {
  if (overrideHex) {
    if (!/^[0-9a-fA-F]{64}$/.test(overrideHex)) {
      throw new KeyLifecycleError(
        'INVALID_WRAPPING_KEY',
        'Wrapping key must be a 64-character hexadecimal AES-256 key.',
      );
    }
    return overrideHex;
  }

  const envKey = process.env.KEY_WRAPPING_SECRET || process.env.AEAD_SECRET_KEY;
  if (envKey && /^[0-9a-fA-F]{64}$/.test(envKey)) {
    return envKey;
  }

  const sessionSecret = process.env.SESSION_SECRET || process.env.BETTER_AUTH_SECRET;
  if (sessionSecret && Buffer.byteLength(sessionSecret, 'utf8') >= 32) {
    return createHash('sha256')
      .update(`aegismed-key-wrapping:v1\0${sessionSecret}`)
      .digest('hex');
  }

  throw new KeyLifecycleError(
    'INVALID_WRAPPING_KEY',
    'KEY_WRAPPING_SECRET or AEAD_SECRET_KEY (64 hex chars) must be configured.',
  );
}

function computeKeyId(algorithm: ManagedKeyAlgorithm, publicKeyPem: string): string {
  const fingerprint = createHash('sha256')
    .update(`${algorithm}\0${publicKeyPem}`)
    .digest('hex')
    .slice(0, 12);
  const nonce = randomBytes(3).toString('hex');
  return `${algorithm}-${fingerprint}-${nonce}`;
}

function keyWrapAad(keyId: string, algorithm: ManagedKeyAlgorithm): string {
  return `aegismed-keyring:v1:${algorithm}:${keyId}`;
}

/**
 * In-memory & serializable Key Lifecycle Manager.
 * Private keys are always stored wrapped with AES-256-GCM (never plaintext in snapshots).
 */
export class ClinicalKeyManager {
  private entries = new Map<string, WrappedKeyEntry>();
  private wrappingKeyHex?: string;

  constructor(options?: { wrappingKeyHex?: string; snapshot?: KeyringSnapshot }) {
    this.wrappingKeyHex = options?.wrappingKeyHex;
    if (options?.snapshot) {
      for (const entry of options.snapshot.entries) {
        this.entries.set(entry.keyId, structuredClone(entry));
      }
    }
  }

  private resolveWrappingKey(): string {
    return getWrappingKeyHex(this.wrappingKeyHex);
  }

  generateKey(
    algorithm: ManagedKeyAlgorithm,
    purpose = algorithm === 'ed25519' ? 'diagnosis-signing' : 'clinical-export',
  ): PublicKeyMetadata {
    const wrappingKey = this.resolveWrappingKey();
    const { publicKey, privateKey } =
      algorithm === 'ed25519'
        ? generateKeyPairSync('ed25519', {
            publicKeyEncoding: { type: 'spki', format: 'pem' },
            privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
          })
        : generateKeyPairSync('x25519', {
            publicKeyEncoding: { type: 'spki', format: 'pem' },
            privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
          });

    const keyId = computeKeyId(algorithm, publicKey);
    const wrappedPrivateKey = encryptAEAD(
      privateKey,
      wrappingKey,
      keyWrapAad(keyId, algorithm),
    );

    const entry: WrappedKeyEntry = {
      keyId,
      algorithm,
      publicKeyPem: publicKey,
      status: 'active',
      purpose,
      createdAt: new Date().toISOString(),
      wrappedPrivateKey,
    };

    this.entries.set(keyId, entry);
    return toPublicMetadata(entry);
  }

  getActiveKey(algorithm: ManagedKeyAlgorithm): PublicKeyMetadata {
    const active = Array.from(this.entries.values())
      .filter((entry) => entry.algorithm === algorithm && entry.status === 'active')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (active.length === 0) {
      throw new KeyLifecycleError(
        'NO_ACTIVE_KEY',
        `No active ${algorithm} key is available in the keyring.`,
      );
    }

    return toPublicMetadata(active[0]);
  }

  ensureActiveKey(
    algorithm: ManagedKeyAlgorithm,
    purpose?: string,
  ): PublicKeyMetadata {
    try {
      return this.getActiveKey(algorithm);
    } catch (error) {
      if (error instanceof KeyLifecycleError && error.code === 'NO_ACTIVE_KEY') {
        return this.generateKey(algorithm, purpose);
      }
      throw error;
    }
  }

  getKeyMetadata(keyId: string): PublicKeyMetadata | null {
    const entry = this.entries.get(keyId);
    return entry ? toPublicMetadata(entry) : null;
  }

  listPublicKeys(algorithm?: ManagedKeyAlgorithm): PublicKeyMetadata[] {
    return Array.from(this.entries.values())
      .filter((entry) => !algorithm || entry.algorithm === algorithm)
      .map(toPublicMetadata)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  unwrapPrivateKeyForOperation(
    keyId: string,
    expectedAlgorithm: ManagedKeyAlgorithm,
    operation: 'sign' | 'decrypt',
  ): { metadata: PublicKeyMetadata; privateKeyPem: string } {
    const entry = this.entries.get(keyId);
    if (!entry) {
      throw new KeyLifecycleError('KEY_NOT_FOUND', `Key '${keyId}' was not found.`);
    }
    if (entry.algorithm !== expectedAlgorithm) {
      throw new KeyLifecycleError(
        'ALGORITHM_MISMATCH',
        `Key '${keyId}' uses ${entry.algorithm}, expected ${expectedAlgorithm}.`,
      );
    }
    if (entry.status === 'revoked') {
      throw new KeyLifecycleError(
        'KEY_REVOKED',
        `Key '${keyId}' has been revoked and cannot be used.`,
      );
    }
    if (operation === 'sign' && entry.status === 'rotated') {
      throw new KeyLifecycleError(
        'KEY_ROTATED',
        `Key '${keyId}' has been rotated and cannot create new signatures.`,
      );
    }

    const wrappingKey = this.resolveWrappingKey();
    const expectedAad = keyWrapAad(entry.keyId, entry.algorithm);
    if (entry.wrappedPrivateKey.aad !== expectedAad) {
      throw new KeyLifecycleError(
        'INVALID_WRAPPING_KEY',
        'Wrapped key AAD does not match key metadata.',
      );
    }

    try {
      const privateKeyPem = decryptAEAD(entry.wrappedPrivateKey, wrappingKey);
      return {
        metadata: toPublicMetadata(entry),
        privateKeyPem,
      };
    } catch {
      throw new KeyLifecycleError(
        'INVALID_WRAPPING_KEY',
        `Failed to unwrap private key '${keyId}'.`,
      );
    }
  }

  rotateKey(algorithm: ManagedKeyAlgorithm, purpose?: string): {
    previousKeyIds: string[];
    newKey: PublicKeyMetadata;
  } {
    const now = new Date().toISOString();
    const previousKeyIds: string[] = [];

    for (const entry of this.entries.values()) {
      if (entry.algorithm === algorithm && entry.status === 'active') {
        entry.status = 'rotated';
        entry.rotatedAt = now;
        previousKeyIds.push(entry.keyId);
      }
    }

    const newKey = this.generateKey(algorithm, purpose);
    return { previousKeyIds, newKey };
  }

  revokeKey(keyId: string, reason = 'Manual security revocation'): PublicKeyMetadata {
    const entry = this.entries.get(keyId);
    if (!entry) {
      throw new KeyLifecycleError('KEY_NOT_FOUND', `Key '${keyId}' was not found.`);
    }
    if (entry.status !== 'revoked') {
      entry.status = 'revoked';
      entry.revokedAt = new Date().toISOString();
      entry.revocationReason = reason.trim() || 'Manual security revocation';
    }
    return toPublicMetadata(entry);
  }

  exportSnapshot(): KeyringSnapshot {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      entries: Array.from(this.entries.values()).map((entry) => structuredClone(entry)),
    };
  }
}

function toPublicMetadata(entry: WrappedKeyEntry): PublicKeyMetadata {
  return {
    keyId: entry.keyId,
    algorithm: entry.algorithm,
    publicKeyPem: entry.publicKeyPem,
    status: entry.status,
    purpose: entry.purpose,
    createdAt: entry.createdAt,
    ...(entry.rotatedAt ? { rotatedAt: entry.rotatedAt } : {}),
    ...(entry.revokedAt ? { revokedAt: entry.revokedAt } : {}),
    ...(entry.revocationReason ? { revocationReason: entry.revocationReason } : {}),
  };
}

const globalForKeyring = globalThis as typeof globalThis & {
  __aegismedKeyManager?: ClinicalKeyManager;
};

export function getSharedKeyManager(): ClinicalKeyManager {
  if (!globalForKeyring.__aegismedKeyManager) {
    globalForKeyring.__aegismedKeyManager = new ClinicalKeyManager();
  }
  return globalForKeyring.__aegismedKeyManager;
}
