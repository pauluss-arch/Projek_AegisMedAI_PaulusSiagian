'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { daftar, type StateAuth } from '../actions';

export function FormDaftar() {
  const [state, action, isPending] = useActionState<StateAuth, FormData>(daftar, undefined);

  return (
    <form action={action} className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
      {state?.error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-sm text-rose-200"
        >
          {state.error}
        </div>
      )}

      <div>
        <label htmlFor="daftar-name" className="mb-1.5 block text-sm font-medium text-slate-200">
          Nama lengkap
        </label>
        <input
          id="daftar-name"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={100}
          autoComplete="name"
          placeholder="Dr. Aulia Pratama"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="daftar-email" className="mb-1.5 block text-sm font-medium text-slate-200">
          Email
        </label>
        <input
          id="daftar-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="dokter@aegismed.test"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="daftar-password" className="mb-1.5 block text-sm font-medium text-slate-200">
          Kata sandi
        </label>
        <input
          id="daftar-password"
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          placeholder="Minimal 8 karakter"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? 'Mendaftarkan...' : 'Daftar'}
      </button>

      <p className="text-center text-sm text-slate-400">
        Sudah punya akun?{' '}
        <Link href="/masuk" className="font-medium text-cyan-300 hover:underline">
          Masuk di sini
        </Link>
      </p>
    </form>
  );
}
