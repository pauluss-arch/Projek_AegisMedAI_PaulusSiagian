import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../../lib/dal', () => ({
  ambilSesi: vi.fn(),
}));
vi.mock('../../lib/prisma', () => {
  const prismaMock = {
    catalogItem: {
      updateMany: vi.fn(),
      findFirst: vi.fn(),
    },
  };
  return {
    prisma: prismaMock,
    default: prismaMock,
  };
});

import { PATCH } from '../../app/api/v1/items/[id]/route';
import { ambilSesi } from '../../lib/dal';
import { prisma } from '../../lib/prisma';

const ITEM_ID_ANI = 'cmxoh396x00002gv3dcy7a2c0';

describe('PATCH /api/v1/items/[id] (Mitigasi IDOR A01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('mengembalikan 401 jika tanpa sesi', async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);

    const req = new NextRequest(`http://localhost:3000/api/v1/items/${ITEM_ID_ANI}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Judul Baru Tanpa Sesi' }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ id: ITEM_ID_ANI }),
    });

    expect(res.status).toBe(401);
    expect(prisma.catalogItem.updateMany).not.toHaveBeenCalled();
  });

  it('mengembalikan 404 saat PENGGUNA Budi mengubah item milik Ani dan memfilter pemilikId', async () => {
    vi.mocked(ambilSesi).mockResolvedValue({
      id: 'u-budi',
      peran: 'PENGGUNA',
      nama: 'Budi',
      email: 'budi@contoh.test',
    });
    vi.mocked(prisma.catalogItem.updateMany).mockResolvedValue({ count: 0 });

    const req = new NextRequest(`http://localhost:3000/api/v1/items/${ITEM_ID_ANI}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Diubah Budi' }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ id: ITEM_ID_ANI }),
    });

    expect(res.status).toBe(404);
    expect(prisma.catalogItem.updateMany).toHaveBeenCalledWith({
      where: {
        id: ITEM_ID_ANI,
        pemilikId: 'u-budi',
      },
      data: { judul: 'Diubah Budi' },
    });
    expect(console.warn).toHaveBeenCalled();
  });

  it('mengembalikan 200 saat ADMIN mengubah item milik Ani tanpa pembatasan pemilikId', async () => {
    vi.mocked(ambilSesi).mockResolvedValue({
      id: 'u-admin',
      peran: 'ADMIN',
      nama: 'Admin',
      email: 'admin@contoh.test',
    });
    vi.mocked(prisma.catalogItem.updateMany).mockResolvedValue({ count: 1 });
    vi.mocked(prisma.catalogItem.findFirst).mockResolvedValue({
      id: ITEM_ID_ANI,
      judul: 'Diubah Admin',
      deskripsi: 'Item klinis milik Ani',
      aktif: true,
      kategori: 'Clinical',
      dibuatOleh: 'Ani',
      catatan: null,
      pemilikId: 'u-ani',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const req = new NextRequest(`http://localhost:3000/api/v1/items/${ITEM_ID_ANI}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Diubah Admin' }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ id: ITEM_ID_ANI }),
    });

    expect(res.status).toBe(200);
    expect(prisma.catalogItem.updateMany).toHaveBeenCalledWith({
      where: {
        id: ITEM_ID_ANI,
      },
      data: { judul: 'Diubah Admin' },
    });
  });
});
