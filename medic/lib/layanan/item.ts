import 'server-only';

import db from '../db';
import { boleh, cakupanItem, type Pengguna } from '../otorisasi';

export type DataBuatItem = {
  judul: string;
  deskripsi: string;
  kategori?: string;
  catatan?: string;
  aktif?: boolean;
  dibuatOleh?: string;
};

export async function daftarItemMilik(p: Pengguna) {
  return db.catalogItem.findMany({
    where: cakupanItem(p),
    orderBy: { createdAt: 'desc' },
  });
}

export async function hapusItemMilik(p: Pengguna, id: string) {
  return db.catalogItem.deleteMany({
    where: {
      id,
      ...cakupanItem(p),
    },
  });
}

export async function buatItemMilik(p: Pengguna, data: DataBuatItem) {
  if (!boleh(p, 'item:buat')) {
    throw new Error('Tidak memiliki izin untuk membuat item.');
  }

  return db.catalogItem.create({
    data: {
      judul: data.judul,
      deskripsi: data.deskripsi,
      kategori: data.kategori ?? 'Clinical',
      catatan: data.catatan,
      aktif: data.aktif ?? true,
      dibuatOleh: data.dibuatOleh ?? 'Tim Medis',
      pemilikId: p.id,
    },
  });
}
