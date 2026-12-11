'use client';

import { useFormStatus } from 'react-dom';
import { keluar } from '../app/(auth)/actions';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm font-semibold text-slate-200 transition-colors hover:border-rose-500/60 hover:bg-rose-950/50 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? 'Keluar...' : 'Keluar'}
    </button>
  );
}

export function TombolKeluar() {
  return (
    <form action={keluar}>
      <SubmitButton />
    </form>
  );
}
