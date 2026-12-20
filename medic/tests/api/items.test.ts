import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { GET } from '../../app/api/v1/items/route';
import db from '../../lib/db';
import { A, buatDataUji } from '../datauji';

describe('API /api/v1/items', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await buatDataUji();
    await db.catalogItem.create({
      data: {
        judul: 'Protokol Nonaktif Uji',
        deskripsi: 'Item tidak aktif yang tidak boleh muncul pada pencarian publik.',
        aktif: false,
        kategori: 'Archive',
        dibuatOleh: A.nama,
        pemilikId: A.id,
      },
    });
  });

  it('GET 200 mengembalikan hanya item aktif dan menyembunyikan item nonaktif', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/items');
    const res = await GET(req);

    expect(res.status).toBe(200);
    const body = (await res.json()) as Array<{ judul: string; aktif: boolean }>;
    expect(body).toHaveLength(1);
    expect(body[0].judul).toBe('Protokol Uji Milik A');
    expect(body[0].aktif).toBe(true);
  });

  it('GET 200 memfilter pencarian q secara case-insensitive', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/items?q=milik%20a');
    const res = await GET(req);

    expect(res.status).toBe(200);
    const body = (await res.json()) as Array<{ judul: string }>;
    expect(body).toHaveLength(1);
    expect(body[0].judul).toBe('Protokol Uji Milik A');
  });

  it("GET 200 menolak payload SQL injection (%' OR 1=1-- ) dan mengembalikan array kosong", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/v1/items?q=%25'%20OR%201%3D1--%20",
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    const body = (await res.json()) as unknown[];
    expect(body).toEqual([]);
  });

  it('GET 422 jika panjang query q melebihi 50 karakter', async () => {
    const terlaluPanjang = 'a'.repeat(51);
    const req = new NextRequest(`http://localhost:3000/api/v1/items?q=${terlaluPanjang}`);
    const res = await GET(req);

    expect(res.status).toBe(422);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
  });
});
