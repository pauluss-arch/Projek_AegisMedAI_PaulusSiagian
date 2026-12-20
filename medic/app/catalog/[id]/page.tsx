import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import db from '../../../lib/db';

export const metadata: Metadata = {
  title: 'Detail Katalog | AegisMed AI',
};

export default async function KatalogDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;

  const item = await db.catalogItem.findUnique({
    where: { id },
  });

  if (!item) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
          {item.kategori}
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-white">{item.judul}</h1>
        <p className="text-xs text-slate-400">Oleh: {item.dibuatOleh}</p>
      </header>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <p className="text-sm leading-6 text-slate-200">{item.deskripsi}</p>
      </section>
    </main>
  );
}
