'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { tambahItem, hapusItem, judulSudahAda } from '../../lib/data';
import { skemaItem, type MasukanItem } from '../../lib/skema';
import type { StatusForm } from '../../lib/status-form';
import { bacaSesi, hapusSesi } from '../../lib/sesi';

function nilaiForm(formData: FormData): Record<string, string> {
  const nilai = Object.fromEntries(
    [...formData.entries()]
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      .map(([kunci, isi]) => [kunci, isi]),
  );
  if (!('aktif' in nilai)) nilai.aktif = 'false';
  return nilai;
}

export async function simpanItem(_statusSebelumnya: StatusForm, formData: FormData): Promise<StatusForm> {
  const sesi = await bacaSesi();
  if (!sesi) {
    return { pesan: 'Sesi tidak ditemukan. Silakan masuk kembali.' };
  }
  if (sesi.peran !== 'admin') {
    return { pesan: `Akses ditolak (403 Forbidden): Peran '${sesi.peran}' tidak berwenang memodifikasi katalog klinis.` };
  }

  const nilai = nilaiForm(formData);
  const hasil = skemaItem.safeParse(Object.fromEntries(formData.entries()));
  if (!hasil.success) {
    const galat = z.flattenError(hasil.error);
    return { galat: galat.fieldErrors, pesan: galat.formErrors[0] ?? 'Periksa kembali data yang dimasukkan.', nilai };
  }

  const masukan: MasukanItem = hasil.data;
  if (await judulSudahAda(masukan.judul)) {
    return {
      galat: { judul: ['Judul item sudah tersedia. Gunakan judul yang berbeda.'] },
      pesan: 'Item tidak dapat disimpan karena judul sudah digunakan.',
      nilai,
    };
  }

  try {
    await tambahItem(masukan);
  } catch (error) {
    return {
      pesan: error instanceof Error ? error.message : 'Item gagal disimpan.',
      nilai,
    };
  }

  revalidateTag('catalog-item', 'max');
  revalidatePath('/catalog');
  redirect('/catalog');
}

export async function hapusItemAction(formData: FormData): Promise<void> {
  const sesi = await bacaSesi();
  if (!sesi) {
    redirect('/masuk');
  }
  if (sesi.peran !== 'admin') {
    throw new Error(`Akses ditolak (403 Forbidden): Peran '${sesi.peran}' tidak berwenang menghapus item katalog.`);
  }

  const id = formData.get('id');
  if (typeof id === 'string' && id.trim()) {
    const deleted = await hapusItem(id.trim());
    if (deleted) {
      revalidateTag('catalog-item', 'max');
    }
    revalidatePath('/catalog');
  }
}

export async function keluar(): Promise<void> {
  await hapusSesi();
  redirect('/masuk');
}
