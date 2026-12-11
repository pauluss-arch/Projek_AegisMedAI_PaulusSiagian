import type { Metadata } from 'next';
import { connection } from 'next/server';
import { sesiWajib } from '../../lib/dal';
import { daftarItemMilik } from '../../lib/layanan/item';
import { FormBuatItem } from './form-buat-item';
import { FormHapusItem } from './form-hapus-item';

export const metadata: Metadata = {
  title: 'Dasbor | AegisMed AI',
};

export default async function DasborPage() {
  await connection();
  const pengguna = await sesiWajib();
  const items = await daftarItemMilik(pengguna);

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
          Dasbor Terproteksi
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-white">
          Halo, {pengguna.nama}
        </h1>
        <p className="text-sm text-slate-300">
          Peran: <span className="font-semibold text-cyan-300">{pengguna.peran}</span> ({pengguna.email})
        </p>
      </header>

      <FormBuatItem />

      <section aria-labelledby="daftar-item-heading" className="space-y-4">
        <h2 id="daftar-item-heading" className="text-lg font-semibold text-white">
          Daftar Item ({items.length})
        </h2>

        {items.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
            Belum ada item dalam cakupan Anda.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-white">{item.judul}</h3>
                    <span className="rounded-full border border-slate-700 px-2.5 py-0.5 text-xs text-slate-300">
                      {item.kategori}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300">{item.deskripsi}</p>
                  {item.catatan && (
                    <p className="text-xs text-slate-400">Catatan: {item.catatan}</p>
                  )}
                </div>
                <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
                  <span>Oleh: {item.dibuatOleh}</span>
                  <FormHapusItem id={item.id} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
