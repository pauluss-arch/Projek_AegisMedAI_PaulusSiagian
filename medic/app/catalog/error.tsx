"use client";

import { useEffect } from 'react';

type CatalogErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function CatalogError({ error, reset: retry }: CatalogErrorProps) {
  useEffect(() => {
    console.error('galat katalog', error.digest);
  }, [error.digest]);

  return (
    <main
      role="alert"
      className="mx-auto max-w-5xl space-y-4 px-4 py-10 sm:px-6"
    >
      <h1 className="text-2xl font-bold text-white">Katalog gagal dimuat</h1>
      <p className="text-sm text-slate-300">
        Periksa koneksi Anda, lalu coba lagi.
      </p>
      <button
        type="button"
        onClick={retry}
        className="min-h-10 rounded-xl bg-cyan-400 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-300"
      >
        Coba lagi
      </button>
    </main>
  );
}
