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
import { DELETE, GET, PATCH } from '../../app/api/v1/patients/[id]/route';

const NON_EXISTENT_UUID = '00000000-0000-4000-8000-000000000000';

function makeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe('API /api/v1/patients/[id]', () => {
  let existingId = '';

  beforeEach(async () => {
    if (!process.env.DATABASE_URL?.includes('produk_test')) {
      throw new Error('Pengujian harus berjalan pada basis data produk_test.');
    }

    vi.clearAllMocks();
    vi.mocked(bacaSesi).mockResolvedValue({
      namaPengguna: 'admin_test',
      peran: 'admin',
      kedaluwarsa: Math.floor(Date.now() / 1000) + 3600,
    });

    await db.diagnosisRecord.deleteMany();
    await db.patient.deleteMany();

    const created = await db.patient.create({
      data: {
        medicalRecordNum: 'RM-2026-0303',
        name: 'PAT-sintetis-detail',
        age: 50,
        gender: 'female',
        eGFR: 72,
        hasPenicillinAlg: false,
        diagnoses: {
          create: {
            diseaseName: 'Urinary Tract Infection',
            icdCode: 'GC08',
            matchPercentage: 90,
            isRareDisease: false,
            symptomsInput: 'Disuria dan nyeri suprapubik selama dua hari terakhir.',
            prescribedDrug: 'Nitrofurantoin',
          },
        },
      },
    });
    existingId = created.id;
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it('GET 200 mengembalikan detail pasien berdasarkan id', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/patients/${existingId}`);
    const res = await GET(req, makeContext(existingId));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(body.data.id).toBe(existingId);
    expect(body.data.medicalRecordNum).toBe('RM-2026-0303');
    expect(body.data.diagnoses).toHaveLength(1);
  });

  it('GET 404 saat UUID valid tidak ditemukan', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/patients/${NON_EXISTENT_UUID}`);
    const res = await GET(req, makeContext(NON_EXISTENT_UUID));
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body).toMatchObject({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
    });
  });

  it('PATCH 200 memperbarui eGFR dan hasPenicillinAlg serta memanggil revalidateTag', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/patients/${existingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eGFR: 45, hasPenicillinAlg: true }),
    });

    const res = await PATCH(req, makeContext(existingId));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.eGFR).toBe(45);
    expect(body.data.hasPenicillinAlg).toBe(true);
    expect(revalidateTag).toHaveBeenCalledWith('patients', 'max');
  });

  it('PATCH 422 saat data perubahan tidak valid (eGFR di luar batas 5..150)', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/patients/${existingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eGFR: 999 }),
    });

    const res = await PATCH(req, makeContext(existingId));
    const body = await res.json();

    expect(res.status).toBe(422);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body).toMatchObject({
      type: 'about:blank',
      status: 422,
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('DELETE 204 menghapus pasien lalu GET berikutnya mengembalikan 404', async () => {
    const deleteReq = new NextRequest(`http://localhost:3000/api/v1/patients/${existingId}`, {
      method: 'DELETE',
    });
    const deleteRes = await DELETE(deleteReq, makeContext(existingId));

    expect(deleteRes.status).toBe(204);
    expect(await deleteRes.text()).toBe('');
    expect(revalidateTag).toHaveBeenCalledWith('patients', 'max');

    const getReq = new NextRequest(`http://localhost:3000/api/v1/patients/${existingId}`);
    const getRes = await GET(getReq, makeContext(existingId));
    expect(getRes.status).toBe(404);
    expect(getRes.headers.get('content-type')).toContain('application/problem+json');
  });

  it('DELETE 404 saat UUID valid tidak ditemukan', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/patients/${NON_EXISTENT_UUID}`, {
      method: 'DELETE',
    });
    const res = await DELETE(req, makeContext(NON_EXISTENT_UUID));
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body).toMatchObject({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
