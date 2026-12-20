import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/eksternal/obat', () => ({
  ambilInfoObat: vi.fn(),
}));

import { ambilInfoObat } from '../../lib/eksternal/obat';
import { GET } from '../../app/api/v1/obat/route';

describe('API /api/v1/obat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET 200 mengembalikan informasi keamanan obat OpenFDA dengan header Cache-Control: no-store', async () => {
    const tiruan = {
      namaGenerik: 'AMOXICILLIN',
      namaMerek: 'AMOXIL',
      peringatan: 'Monitor reaksi hipersensitivitas.',
      kontraindikasi: 'Alergi penisilin.',
      diperbaruiPada: '20250115',
      sumber: 'OpenFDA' as const,
    };
    vi.mocked(ambilInfoObat).mockResolvedValue(tiruan);

    const req = new NextRequest('http://localhost:3000/api/v1/obat?nama=amoxicillin');
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual(tiruan);
    expect(ambilInfoObat).toHaveBeenCalledWith('amoxicillin');
  });

  it('GET 422 mengembalikan Problem Details saat parameter nama tidak valid', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/obat?nama=a');
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(422);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(422);
    expect(body.title).toBe('Unprocessable Content');
  });

  it('GET 503 mengembalikan Problem Details application/problem+json saat ambilInfoObat null', async () => {
    vi.mocked(ambilInfoObat).mockResolvedValue(null);

    const req = new NextRequest('http://localhost:3000/api/v1/obat?nama=amoxicillin');
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body).toEqual({
      type: 'about:blank',
      title: 'Service Unavailable',
      status: 503,
      detail:
        'Layanan referensi obat OpenFDA belum dapat dihubungi atau data obat tidak ditemukan. Coba lagi beberapa saat.',
    });
  });
});
