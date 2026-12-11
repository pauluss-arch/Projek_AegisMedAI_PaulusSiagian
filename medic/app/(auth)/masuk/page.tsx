import type { Metadata } from 'next';
import { FormMasuk } from './form-masuk';

export const metadata: Metadata = {
  title: 'Masuk | AegisMed AI',
};

export default function MasukPage() {
  return (
    <main className="mx-auto max-w-md space-y-5 px-4 py-12 sm:px-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">Autentikasi</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Masuk ke AegisMed AI</h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">
          Masukkan email dan kata sandi akun Anda untuk mengakses dasbor.
        </p>
      </header>
      <FormMasuk />
    </main>
  );
}
