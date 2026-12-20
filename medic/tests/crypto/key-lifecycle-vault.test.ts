import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  ClinicalKeyManager,
  KeyLifecycleError,
} from '../../src/crypto/keyManager';
import {
  openClinicalExport,
  sealClinicalExport,
} from '../../src/crypto/clinicalVault';

const { mockBacaSesi } = vi.hoisted(() => ({
  mockBacaSesi: vi.fn(),
}));

vi.mock('../../lib/sesi', () => ({
  bacaSesi: mockBacaSesi,
}));

import { GET as getKeysRoute, POST as postKeysRoute } from '../../app/api/v1/keys/route';

const WRAPPING_KEY_A =
  'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
const WRAPPING_KEY_B =
  '9999999999999999999999999999999999999999999999999999999999999999';

describe('Bagian B — Pengelolaan Siklus Hidup Kunci & Brankas Ekspor Klinis', () => {
  let keyManager: ClinicalKeyManager;

  beforeEach(() => {
    keyManager = new ClinicalKeyManager({ wrappingKeyHex: WRAPPING_KEY_A });
    vi.clearAllMocks();
  });

  it('Positif 1: membangkitkan kunci dan menyimpan private key dalam bentuk terbungkus AES-256-GCM', () => {
    const generated = keyManager.generateKey('x25519', 'clinical-export');
    const snapshot = keyManager.exportSnapshot();

    expect(snapshot.entries).toHaveLength(1);
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain('BEGIN PRIVATE KEY');
    expect(snapshot.entries[0].wrappedPrivateKey.ciphertext.length).toBeGreaterThan(0);

    const restored = new ClinicalKeyManager({
      wrappingKeyHex: WRAPPING_KEY_A,
      snapshot,
    });
    const unwrapped = restored.unwrapPrivateKeyForOperation(
      generated.keyId,
      'x25519',
      'decrypt',
    );
    expect(unwrapped.privateKeyPem).toContain('BEGIN PRIVATE KEY');
  });

  it('Positif 2: rotasi kunci menandai kunci lama rotated dan menerbitkan kunci active baru', () => {
    const initial = keyManager.generateKey('x25519', 'clinical-export');
    const sealedWithOld = sealClinicalExport('Ringkasan klinis sintetis pasien A', {
      patientId: '22222222-2222-4222-8222-222222222222',
      recipientKeyId: initial.keyId,
      keyManager,
    });

    const rotation = keyManager.rotateKey('x25519', 'clinical-export');
    expect(rotation.previousKeyIds).toEqual([initial.keyId]);
    expect(rotation.newKey.status).toBe('active');
    expect(keyManager.getKeyMetadata(initial.keyId)?.status).toBe('rotated');

    // Ekspor historis tetap dapat dibuka dengan kunci rotated.
    const opened = openClinicalExport(sealedWithOld, { keyManager });
    expect(opened).toBe('Ringkasan klinis sintetis pasien A');

    // Enkripsi baru dengan kunci rotated ditolak.
    expect(() =>
      sealClinicalExport('Data baru', {
        patientId: '22222222-2222-4222-8222-222222222222',
        recipientKeyId: initial.keyId,
        keyManager,
      }),
    ).toThrow(KeyLifecycleError);
  });

  it('Positif 3: enkripsi hibrida X25519 + HKDF-SHA256 + AES-256-GCM melakukan round-trip dengan AAD terikat', () => {
    const summary = JSON.stringify({
      patientRef: 'RM-2026-0101',
      diagnosis: 'Synthetic Rare Disorder',
      eGFR: 72,
    });

    const sealed = sealClinicalExport(summary, {
      patientId: '33333333-3333-4333-8333-333333333333',
      purpose: 'pharmacy-dispense',
      keyManager,
    });

    expect(sealed.algorithm).toBe('x25519-hkdf-sha256-aes-256-gcm');
    expect(sealed.ciphertext).not.toContain('Synthetic Rare Disorder');

    const plaintext = openClinicalExport(sealed, { keyManager });
    expect(plaintext).toBe(summary);
  });

  it('Positif 4: API /api/v1/keys mengizinkan dokter/admin membangkitkan dan melihat metadata kunci publik tanpa membocorkan private key', async () => {
    process.env.KEY_WRAPPING_SECRET = WRAPPING_KEY_A;
    mockBacaSesi.mockResolvedValue({
      namaPengguna: 'admin@contoh.test',
      peran: 'admin',
      kedaluwarsa: Math.floor(Date.now() / 1000) + 3600,
    });

    const postReq = new NextRequest('http://localhost:3000/api/v1/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate', algorithm: 'ed25519' }),
    });
    const postRes = await postKeysRoute(postReq);
    const postBody = await postRes.json();

    expect(postRes.status).toBe(201);
    expect(postBody.data.algorithm).toBe('ed25519');
    expect(postBody.data.wrappedPrivateKey).toBeUndefined();

    const getRes = await getKeysRoute();
    const getBody = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(Array.isArray(getBody.data)).toBe(true);
    expect(JSON.stringify(getBody)).not.toContain('BEGIN PRIVATE KEY');
  });

  it('Negatif 1: pencabutan kunci (revokeKey) menolak enkripsi baru dan menolak dekripsi ekspor (KEY_REVOKED)', () => {
    const key = keyManager.generateKey('x25519', 'clinical-export');
    const sealed = sealClinicalExport('Catatan klinis sensitif sintetis', {
      patientId: '44444444-4444-4444-8444-444444444444',
      recipientKeyId: key.keyId,
      keyManager,
    });

    keyManager.revokeKey(key.keyId, 'Kompromi perangkat kerja');

    expect(() =>
      sealClinicalExport('Percobaan baru', {
        patientId: '44444444-4444-4444-8444-444444444444',
        recipientKeyId: key.keyId,
        keyManager,
      }),
    ).toThrow(/revoked/i);

    expect(() => openClinicalExport(sealed, { keyManager })).toThrow(/revoked/i);
  });

  it('Negatif 2: wrapping key salah, tampering AAD/ciphertext, dan akses peran pasien ke /api/v1/keys ditolak', async () => {
    const key = keyManager.generateKey('x25519', 'clinical-export');
    const snapshot = keyManager.exportSnapshot();

    const wrongKm = new ClinicalKeyManager({
      wrappingKeyHex: WRAPPING_KEY_B,
      snapshot,
    });
    expect(() =>
      wrongKm.unwrapPrivateKeyForOperation(key.keyId, 'x25519', 'decrypt'),
    ).toThrow(KeyLifecycleError);

    const sealed = sealClinicalExport('Data rahasia sintetis', {
      patientId: '55555555-5555-4555-8555-555555555555',
      recipientKeyId: key.keyId,
      keyManager,
    });
    expect(() =>
      openClinicalExport(
        { ...sealed, patientId: '66666666-6666-4666-8666-666666666666' },
        { keyManager },
      ),
    ).toThrow();

    mockBacaSesi.mockResolvedValue({
      namaPengguna: 'pasien.sintetis',
      peran: 'pasien',
      kedaluwarsa: Math.floor(Date.now() / 1000) + 3600,
    });
    const forbiddenReq = new NextRequest('http://localhost:3000/api/v1/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate', algorithm: 'x25519' }),
    });
    const forbiddenRes = await postKeysRoute(forbiddenReq);
    expect(forbiddenRes.status).toBe(403);
  });
});
