import 'server-only';

import db from '../db';

export async function cariItemPublik(q: string) {
  return db.catalogItem.findMany({
    where: {
      aktif: true,
      ...(q
        ? {
            judul: {
              contains: q,
              mode: 'insensitive',
            },
          }
        : {}),
    },
    select: {
      id: true,
      judul: true,
      deskripsi: true,
      aktif: true,
      kategori: true,
      dibuatOleh: true,
      pemilikId: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}
