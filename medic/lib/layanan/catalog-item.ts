import { cacheLife, cacheTag } from 'next/cache';
import db from '../db';

export async function daftarCatalogItemPublik() {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog-item');

  const items = await db.catalogItem.findMany({
    orderBy: { id: 'asc' },
  });

  return {
    items,
    diambilPada: new Date().toISOString(),
  };
}
