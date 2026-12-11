'use client';

import { useActionState } from 'react';
import { hapusItem, type StateItem } from './actions';

export function FormHapusItem({ id }: { id: string }) {
  const [state, action, isPending] = useActionState<StateItem, FormData>(hapusItem, undefined);

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-900/60 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? 'Menghapus...' : 'Hapus'}
      </button>
      {state?.error && (
        <p role="alert" className="text-xs text-rose-300">
          {state.error}
        </p>
      )}
    </form>
  );
}
