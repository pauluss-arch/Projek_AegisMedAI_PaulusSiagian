import type { Metadata } from 'next';
import { FormDaftar } from './form-daftar';

export const metadata: Metadata = {
  title: 'Daftar | AegisMed AI',
};

export default function DaftarPage() {
  return (
    <main className="mx-auto max-w-md space-y-5 px-4 py-12 sm:px-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">Registrasi</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Daftar Akun Baru</h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">
          Buat akun pengguna untuk mulai mengelola data pada AegisMed AI.
        </p>
      </header>
      <FormDaftar />
    </main>
  );
}
