'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ambilSesi } from '../../lib/dal';
import { buatItemMilik, hapusItemMilik } from '../../lib/layanan/item';
import { boleh } from '../../lib/otorisasi';

export type StateItem = {
  error?: string;
  success?: boolean;
} | undefined;

const SkemaBuatItem = z.object({
  judul: z
    .string()
    .trim()
    .min(3, 'Judul minimal 3 karakter.')
    .max(100, 'Judul maksimal 100 karakter.'),
  deskripsi: z
    .string()
    .trim()
    .min(10, 'Deskripsi minimal 10 karakter.')
    .max(1000, 'Deskripsi maksimal 1000 karakter.'),
  kategori: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .optional(),
  catatan: z
    .string()
    .trim()
    .max(500)
    .optional(),
});

const SkemaHapusItem = z.object({
  id: z.string().trim().min(1, 'ID item tidak valid.'),
});

export async function buatItem(_prevState: StateItem, formData: FormData): Promise<StateItem> {
  const p = await ambilSesi();
  if (!p) {
    return { error: 'Anda harus masuk terlebih dahulu.' };
  }

  if (!boleh(p, 'item:buat')) {
    return { error: 'Anda tidak memiliki izin untuk membuat item.' };
  }

  const parsed = SkemaBuatItem.safeParse({
    judul: formData.get('judul'),
    deskripsi: formData.get('deskripsi'),
    kategori: formData.get('kategori') || undefined,
    catatan: formData.get('catatan') || undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Data item tidak valid.',
    };
  }

  await buatItemMilik(p, {
    ...parsed.data,
    dibuatOleh: p.nama,
  });

  revalidatePath('/dasbor');
  return { success: true };
}

export async function hapusItem(_prevState: StateItem, formData: FormData): Promise<StateItem> {
  const p = await ambilSesi();
  if (!p) {
    return { error: 'Anda harus masuk terlebih dahulu.' };
  }

  const parsed = SkemaHapusItem.safeParse({
    id: formData.get('id'),
  });

  if (!parsed.success) {
    return { error: 'ID item tidak valid.' };
  }

  const hasil = await hapusItemMilik(p, parsed.data.id);
  if (hasil.count === 0) {
    return { error: 'Item tidak ditemukan.' };
  }

  revalidatePath('/dasbor');
  return { success: true };
}
