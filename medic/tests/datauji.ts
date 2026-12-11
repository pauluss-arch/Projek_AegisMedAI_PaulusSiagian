import db from '../lib/db';
import type { SesiPengguna } from '../lib/dal';

export const A: SesiPengguna = {
  id: 'user-uji-a',
  peran: 'PENGGUNA',
  nama: 'Pengguna A',
  email: 'a@contoh.test',
};

export const B: SesiPengguna = {
  id: 'user-uji-b',
  peran: 'PENGGUNA',
  nama: 'Pengguna B',
  email: 'b@contoh.test',
};

export const ADMIN: SesiPengguna = {
  id: 'user-uji-admin',
  peran: 'ADMIN',
  nama: 'Admin Uji',
  email: 'admin@contoh.test',
};

export async function buatDataUji() {
  if (!process.env.DATABASE_URL?.includes('produk_test')) {
    throw new Error('Pengujian harus berjalan pada basis data produk_test.');
  }

  await db.catalogItem.deleteMany();
  await db.session.deleteMany();
  await db.account.deleteMany();
  await db.verification.deleteMany();
  await db.user.deleteMany();

  await db.user.createMany({
    data: [
      {
        id: A.id,
        name: A.nama,
        email: A.email,
        emailVerified: true,
        role: A.peran,
      },
      {
        id: B.id,
        name: B.nama,
        email: B.email,
        emailVerified: true,
        role: B.peran,
      },
      {
        id: ADMIN.id,
        name: ADMIN.nama,
        email: ADMIN.email,
        emailVerified: true,
        role: ADMIN.peran,
      },
    ],
  });

  const itemMilikA = await db.catalogItem.create({
    data: {
      judul: 'Protokol Uji Milik A',
      deskripsi: 'Item klinis sintetis untuk pengujian otorisasi dan IDOR.',
      kategori: 'Clinical',
      dibuatOleh: A.nama,
      pemilikId: A.id,
    },
  });

  return { itemMilikA };
}
