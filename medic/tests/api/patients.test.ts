import { NextRequest } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock('../../lib/sesi', () => ({
  bacaSesi: vi.fn(),
}));

import { revalidateTag } from 'next/cache';
import db from '../../lib/db';
import { bacaSesi } from '../../lib/sesi';
import { GET, POST } from '../../app/api/v1/patients/route';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const validCreatePayload = {
  medicalRecordNum: 'RM-2026-0202',
  name: 'Pasien Uji Dua',
  age: 34,
  gender: 'female' as const,
  eGFR: 95,
  hasPenicillinAlg: false,
  diseaseName: 'Community-Acquired Pneumonia',
  icdCode: 'CA40',
  matchPercentage: 88,
  isRareDisease: false,
  symptoms: 'Demam tinggi, batuk produktif, dan sesak napas selama tiga hari.',
  prescribedDrug: 'Azithromycin',
};

describe('API /api/v1/patients', () => {
  beforeEach(async () => {
    if (!process.env.DATABASE_URL?.includes('produk_test')) {
      throw new Error('Pengujian harus berjalan pada basis data produk_test.');
    }

    vi.clearAllMocks();
    vi.stubEnv('SESSION_SECRET', 'test-session-secret-minimum-32-bytes-long!');
    vi.mocked(bacaSesi).mockResolvedValue({
      namaPengguna: 'admin_test',
      peran: 'admin',
      kedaluwarsa: Math.floor(Date.now() / 1000) + 3600,
    });

    await db.diagnosisRecord.deleteMany();
    await db.patient.deleteMany();

    await db.patient.create({
      data: {
        medicalRecordNum: 'RM-2026-0101',
        name: 'PAT-sintetis-awal',
        age: 42,
        gender: 'male',
        eGFR: 85,
        hasPenicillinAlg: false,
        diagnoses: {
          create: {
            diseaseName: 'Bacterial Sinusitis',
            icdCode: 'CA0A',
            matchPercentage: 82,
            isRareDisease: false,
            symptomsInput: 'Nyeri wajah, hidung tersumbat, dan demam ringan.',
            prescribedDrug: 'Amoxicillin',
          },
        },
      },
    });
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it('GET 200 mengembalikan daftar berisi satu pasien beserta metadata paginasi', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/patients');
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(body.data).toHaveLength(1);
    expect(body.data[0].medicalRecordNum).toBe('RM-2026-0101');
    expect(body.data[0].diagnoses).toHaveLength(1);
    expect(body.meta).toEqual({
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    });
  });

  it.each([
    ['limit melebihi maksimum 50', 'limit=51'],
    ['page bernilai 0', 'page=0'],
    ['ageMin lebih besar dari ageMax', 'ageMin=60&ageMax=20'],
    ['gender di luar enum', 'gender=lainnya'],
    ['medicalRecordNum tidak sesuai pola', 'medicalRecordNum=SALAH'],
  ])('GET 400 untuk query tidak valid (%s)', async (_label, query) => {
    const req = new NextRequest(`http://localhost:3000/api/v1/patients?${query}`);
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body).toMatchObject({
      type: 'about:blank',
      status: 400,
    });
    expect(typeof body.title).toBe('string');
    expect(typeof body.detail).toBe('string');
  });

  it('POST 201 membuat pasien baru, mengembalikan header Location, dan memanggil revalidateTag', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/patients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validCreatePayload),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.data.id).toMatch(UUID_REGEX);
    expect(body.data.medicalRecordNum).toBe(validCreatePayload.medicalRecordNum);
    expect(body.data.diagnoses).toHaveLength(1);
    expect(res.headers.get('location')).toBe(`/api/v1/patients/${body.data.id}`);
    expect(revalidateTag).toHaveBeenCalledTimes(1);
    expect(revalidateTag).toHaveBeenCalledWith('patients', 'max');
  });

  it.each([
    {
      skenario: 'JSON rusak',
      rawBody: '{"medicalRecordNum": ',
      expectedStatus: 400,
    },
    {
      skenario: 'field wajib kosong (name dan diseaseName)',
      rawBody: JSON.stringify({
        ...validCreatePayload,
        name: '',
        diseaseName: '',
      }),
      expectedStatus: 422,
    },
    {
      skenario: 'nilai enum gender di luar pilihan',
      rawBody: JSON.stringify({
        ...validCreatePayload,
        gender: 'nonbinary',
      }),
      expectedStatus: 422,
    },
  ])(
    'POST $expectedStatus untuk kasus galat ($skenario) tanpa memanggil revalidateTag',
    async ({ rawBody, expectedStatus }) => {
      const req = new NextRequest('http://localhost:3000/api/v1/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
      });

      const res = await POST(req);
      const body = await res.json();

      expect(res.status).toBe(expectedStatus);
      expect(res.headers.get('content-type')).toContain('application/problem+json');
      expect(body).toMatchObject({
        type: 'about:blank',
        status: expectedStatus,
      });
      expect(typeof body.title).toBe('string');
      expect(typeof body.detail).toBe('string');
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});
