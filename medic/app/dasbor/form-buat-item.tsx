'use client';

import { useActionState } from 'react';
import { buatItem, type StateItem } from './actions';

export function FormBuatItem() {
  const [state, action, isPending] = useActionState<StateItem, FormData>(buatItem, undefined);

  return (
    <form action={action} className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
      <h2 className="text-lg font-semibold text-white">Tambah Item Baru</h2>

      {state?.error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-sm text-rose-200"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-sm text-emerald-200"
        >
          Item berhasil ditambahkan.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="item-judul" className="mb-1.5 block text-sm font-medium text-slate-200">
            Judul
          </label>
          <input
            id="item-judul"
            name="judul"
            type="text"
            required
            minLength={3}
            maxLength={100}
            placeholder="Protokol Sepsis Dewasa"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="item-kategori" className="mb-1.5 block text-sm font-medium text-slate-200">
            Kategori
          </label>
          <input
            id="item-kategori"
            name="kategori"
            type="text"
            maxLength={50}
            defaultValue="Clinical"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="item-deskripsi" className="mb-1.5 block text-sm font-medium text-slate-200">
          Deskripsi
        </label>
        <textarea
          id="item-deskripsi"
          name="deskripsi"
          required
          minLength={10}
          maxLength={1000}
          rows={3}
          placeholder="Ringkasan indikasi klinis dan tata laksana awal..."
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="item-catatan" className="mb-1.5 block text-sm font-medium text-slate-200">
          Catatan (opsional)
        </label>
        <input
          id="item-catatan"
          name="catatan"
          type="text"
          maxLength={500}
          placeholder="Catatan tambahan..."
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? 'Menyimpan...' : 'Simpan Item'}
      </button>
    </form>
  );
}
