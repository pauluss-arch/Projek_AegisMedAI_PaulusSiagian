import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../../lib/dal', () => ({
  ambilSesi: vi.fn(),
}));

import { DELETE as hapusItemApi } from '../../app/api/v1/items/[id]/route';
import { GET as daftarPenggunaApi } from '../../app/api/v1/pengguna/route';
import { ambilSesi, type SesiPengguna } from '../../lib/dal';
import { A, ADMIN, B, buatDataUji } from '../datauji';

describe('Matriks Akses API Item dan Pengguna', () => {
  let itemIdA: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { itemMilikA } = await buatDataUji();
    itemIdA = itemMilikA.id;
  });

  describe('DELETE /api/v1/items/[id]', () => {
    it.each<{
      nama: string;
      sesi: SesiPengguna | null;
      statusHarapan: number;
    }>([
      { nama: 'tanpa sesi (401)', sesi: null, statusHarapan: 401 },
      { nama: 'pengguna lain B / IDOR (404)', sesi: B, statusHarapan: 404 },
      { nama: 'pemilik A (204)', sesi: A, statusHarapan: 204 },
      { nama: 'ADMIN (204)', sesi: ADMIN, statusHarapan: 204 },
    ])('$nama', async ({ sesi, statusHarapan }) => {
      vi.mocked(ambilSesi).mockResolvedValue(sesi);

      const req = new NextRequest(`http://localhost:3000/api/v1/items/${itemIdA}`, {
        method: 'DELETE',
      });
      const res = await hapusItemApi(req, {
        params: Promise.resolve({ id: itemIdA }),
      });

      expect(res.status).toBe(statusHarapan);
    });
  });

  describe('GET /api/v1/pengguna', () => {
    it.each<{
      nama: string;
      sesi: SesiPengguna | null;
      statusHarapan: number;
    }>([
      { nama: 'tanpa sesi (401)', sesi: null, statusHarapan: 401 },
      { nama: 'PENGGUNA A (403)', sesi: A, statusHarapan: 403 },
      { nama: 'ADMIN (200)', sesi: ADMIN, statusHarapan: 200 },
    ])('$nama', async ({ sesi, statusHarapan }) => {
      vi.mocked(ambilSesi).mockResolvedValue(sesi);

      const res = await daftarPenggunaApi();
      expect(res.status).toBe(statusHarapan);

      if (statusHarapan === 200) {
        const body = (await res.json()) as {
          data: Array<{ id: string; name: string; email: string; role: string }>;
        };
        expect(body.data.length).toBeGreaterThanOrEqual(3);
        expect(Object.keys(body.data[0]).sort()).toEqual(['email', 'id', 'name', 'role']);
      }
    });
  });
});
