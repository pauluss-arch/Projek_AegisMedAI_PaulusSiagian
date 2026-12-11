import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));
vi.mock('../../lib/dal', () => ({
  ambilSesi: vi.fn(),
}));

import { revalidatePath } from 'next/cache';
import { hapusItem } from '../../app/dasbor/actions';
import { ambilSesi, type SesiPengguna } from '../../lib/dal';
import db from '../../lib/db';
import { A, B, buatDataUji } from '../datauji';

describe('Server Action hapusItem', () => {
  let itemIdA: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { itemMilikA } = await buatDataUji();
    itemIdA = itemMilikA.id;
  });

  it.each<{
    nama: string;
    sesi: SesiPengguna | null;
    errorHarapan: string | undefined;
    sisaBarisHarapan: number;
    harusRevalidate: boolean;
  }>([
    {
      nama: 'tanpa sesi ditolak dan item tetap ada',
      sesi: null,
      errorHarapan: 'Anda harus masuk terlebih dahulu.',
      sisaBarisHarapan: 1,
      harusRevalidate: false,
    },
    {
      nama: 'pengguna lain B (IDOR) mendapat Item tidak ditemukan dan item tetap ada',
      sesi: B,
      errorHarapan: 'Item tidak ditemukan.',
      sisaBarisHarapan: 1,
      harusRevalidate: false,
    },
    {
      nama: 'pemilik A berhasil menghapus item',
      sesi: A,
      errorHarapan: undefined,
      sisaBarisHarapan: 0,
      harusRevalidate: true,
    },
  ])('$nama', async ({ sesi, errorHarapan, sisaBarisHarapan, harusRevalidate }) => {
    vi.mocked(ambilSesi).mockResolvedValue(sesi);

    const formData = new FormData();
    formData.set('id', itemIdA);

    const hasil = await hapusItem(undefined, formData);

    expect(hasil?.error).toBe(errorHarapan);
    expect(await db.catalogItem.count()).toBe(sisaBarisHarapan);

    if (harusRevalidate) {
      expect(revalidatePath).toHaveBeenCalledWith('/dasbor');
    } else {
      expect(revalidatePath).not.toHaveBeenCalled();
    }
  });
});
