import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  ClinicalKeyManager,
  getSharedKeyManager,
} from '../../src/crypto/keyManager';
import {
  parseDiagnosisSignature,
  signDiagnosisPayload,
  verifyDiagnosisSignature,
  type DiagnosisSignaturePayload,
} from '../../src/crypto/diagnosisSignature';

const { mockBacaSesi, mockFindUnique } = vi.hoisted(() => ({
  mockBacaSesi: vi.fn(),
  mockFindUnique: vi.fn(),
}));

vi.mock('../../lib/sesi', () => ({
  bacaSesi: mockBacaSesi,
}));

vi.mock('../../lib/db', () => ({
  default: {
    diagnosisRecord: {
      findUnique: mockFindUnique,
    },
  },
}));

import { GET as verifyDiagnosisRoute } from '../../app/api/v1/diagnoses/[id]/verify/route';

const TEST_WRAPPING_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const SAMPLE_PAYLOAD: DiagnosisSignaturePayload = {
  diagnosisId: '11111111-1111-4111-8111-111111111111',
  patientId: '22222222-2222-4222-8222-222222222222',
  recordedAt: '2026-12-20T08:00:00.000Z',
  diseaseName: 'Community-Acquired Pneumonia',
  icdCode: 'CA40.0',
  matchPercentage: 87.5,
  isRareDisease: false,
  prescribedDrug: 'Azithromycin 500 mg (synthetic)',
};

describe('Bagian A — Ed25519 Digital Signature pada Alur Diagnosis', () => {
  let keyManager: ClinicalKeyManager;

  beforeEach(() => {
    keyManager = new ClinicalKeyManager({ wrappingKeyHex: TEST_WRAPPING_KEY });
    vi.clearAllMocks();
  });

  it('Positif 1: menandatangani payload diagnosis dan memverifikasi dengan kunci publik Ed25519', () => {
    const signed = signDiagnosisPayload(SAMPLE_PAYLOAD, { keyManager });

    expect(signed.signature.startsWith('ed25519:v1:')).toBe(true);
    const parsed = parseDiagnosisSignature(signed.signature);
    expect(parsed).not.toBeNull();
    expect(parsed?.keyId).toBe(signed.keyId);

    const verification = verifyDiagnosisSignature(SAMPLE_PAYLOAD, signed.signature, {
      keyManager,
    });
    expect(verification.valid).toBe(true);
    if (verification.valid) {
      expect(verification.status).toBe('VERIFIED');
      expect(verification.algorithm).toBe('ed25519');
      expect(verification.keyId).toBe(signed.keyId);
    }
  });

  it('Positif 2: serialisasi kanonis memverifikasi payload dengan prescribedDrug null secara konsisten', () => {
    const payloadWithoutDrug: DiagnosisSignaturePayload = {
      ...SAMPLE_PAYLOAD,
      prescribedDrug: null,
      isRareDisease: true,
    };

    const signed = signDiagnosisPayload(payloadWithoutDrug, { keyManager });
    const verification = verifyDiagnosisSignature(
      { ...payloadWithoutDrug },
      signed.signature,
      { publicKeyPem: signed.publicKeyPem },
    );

    expect(verification.valid).toBe(true);
  });

  it('Positif 3: tanda tangan historis tetap terverifikasi setelah kunci dirotasi (status rotated)', () => {
    const signed = signDiagnosisPayload(SAMPLE_PAYLOAD, { keyManager });
    const rotation = keyManager.rotateKey('ed25519', 'diagnosis-signing');

    expect(rotation.previousKeyIds).toContain(signed.keyId);
    expect(rotation.newKey.keyId).not.toBe(signed.keyId);

    const verification = verifyDiagnosisSignature(SAMPLE_PAYLOAD, signed.signature, {
      keyManager,
    });
    expect(verification.valid).toBe(true);
    if (verification.valid) {
      expect(verification.keyStatus).toBe('rotated');
    }
  });

  it('Positif 4: GET /api/v1/diagnoses/[id]/verify mengembalikan 200 VERIFIED untuk diagnosis valid', async () => {
    process.env.KEY_WRAPPING_SECRET = TEST_WRAPPING_KEY;
    const sharedKm = getSharedKeyManager();
    const signed = signDiagnosisPayload(SAMPLE_PAYLOAD, { keyManager: sharedKm });

    mockBacaSesi.mockResolvedValue({
      namaPengguna: 'dr.synthetic',
      peran: 'dokter',
      kedaluwarsa: Math.floor(Date.now() / 1000) + 3600,
    });
    mockFindUnique.mockResolvedValue({
      id: SAMPLE_PAYLOAD.diagnosisId,
      patientId: SAMPLE_PAYLOAD.patientId,
      diseaseName: SAMPLE_PAYLOAD.diseaseName,
      icdCode: SAMPLE_PAYLOAD.icdCode,
      matchPercentage: SAMPLE_PAYLOAD.matchPercentage,
      isRareDisease: SAMPLE_PAYLOAD.isRareDisease,
      prescribedDrug: SAMPLE_PAYLOAD.prescribedDrug,
      digitalSignature: signed.signature,
      createdAt: new Date(SAMPLE_PAYLOAD.recordedAt),
    });

    const req = new NextRequest(
      `http://localhost:3000/api/v1/diagnoses/${SAMPLE_PAYLOAD.diagnosisId}/verify`,
    );
    const res = await verifyDiagnosisRoute(req, {
      params: Promise.resolve({ id: SAMPLE_PAYLOAD.diagnosisId }),
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.valid).toBe(true);
    expect(body.status).toBe('VERIFIED');
    expect(body.keyId).toBe(signed.keyId);
  });

  it('Negatif 1: modifikasi data diagnosis/resep setelah penandatanganan ditolak (SIGNATURE_MISMATCH)', () => {
    const signed = signDiagnosisPayload(SAMPLE_PAYLOAD, { keyManager });
    const tamperedPayload: DiagnosisSignaturePayload = {
      ...SAMPLE_PAYLOAD,
      prescribedDrug: 'Amoxicillin 500 mg (tampered)',
    };

    const verification = verifyDiagnosisSignature(tamperedPayload, signed.signature, {
      keyManager,
    });
    expect(verification.valid).toBe(false);
    if (!verification.valid) {
      expect(verification.status).toBe('SIGNATURE_MISMATCH');
    }
  });

  it('Negatif 2: tanda tangan yang dimodifikasi atau format demo lama ditolak (fail-closed)', () => {
    const signed = signDiagnosisPayload(SAMPLE_PAYLOAD, { keyManager });
    const lastChar = signed.signature.slice(-1);
    const flippedChar = lastChar === 'A' ? 'B' : 'A';
    const tamperedSig = `${signed.signature.slice(0, -1)}${flippedChar}`;

    const tamperedResult = verifyDiagnosisSignature(SAMPLE_PAYLOAD, tamperedSig, {
      keyManager,
    });
    expect(tamperedResult.valid).toBe(false);

    const legacyResult = verifyDiagnosisSignature(
      SAMPLE_PAYLOAD,
      'demo-hmac-sha256:v1:2026-12-20T08:00:00.000Z:deadbeef',
      { keyManager },
    );
    expect(legacyResult.valid).toBe(false);
    if (!legacyResult.valid) {
      expect(legacyResult.status).toBe('LEGACY_DEMO_SIGNATURE');
    }
  });

  it('Negatif 3: verifikasi menggunakan kunci publik milik pasangan lain ditolak', () => {
    const signed = signDiagnosisPayload(SAMPLE_PAYLOAD, { keyManager });
    const otherKey = keyManager.generateKey('ed25519', 'other-physician');

    const verification = verifyDiagnosisSignature(SAMPLE_PAYLOAD, signed.signature, {
      publicKeyPem: otherKey.publicKeyPem,
    });
    expect(verification.valid).toBe(false);
    if (!verification.valid) {
      expect(verification.status).toBe('SIGNATURE_MISMATCH');
    }
  });

  it('Negatif 4: kunci yang dicabut (revoked) ditolak saat verifikasi dan endpoint tanpa sesi ditolak 401', async () => {
    const signed = signDiagnosisPayload(SAMPLE_PAYLOAD, { keyManager });
    keyManager.revokeKey(signed.keyId, 'Perangkat dokter dilaporkan hilang');

    const revokedVerification = verifyDiagnosisSignature(SAMPLE_PAYLOAD, signed.signature, {
      keyManager,
    });
    expect(revokedVerification.valid).toBe(false);
    if (!revokedVerification.valid) {
      expect(revokedVerification.status).toBe('KEY_REVOKED');
    }

    mockBacaSesi.mockResolvedValue(null);
    const req = new NextRequest(
      `http://localhost:3000/api/v1/diagnoses/${SAMPLE_PAYLOAD.diagnosisId}/verify`,
    );
    const res = await verifyDiagnosisRoute(req, {
      params: Promise.resolve({ id: SAMPLE_PAYLOAD.diagnosisId }),
    });
    expect(res.status).toBe(401);
  });
});
