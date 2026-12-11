import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from './auth';
import type { Pengguna, Peran } from './otorisasi';

export type SesiPengguna = Pengguna & {
  nama: string;
  email: string;
};

function petakanPeran(role: unknown): Peran {
  return role === 'ADMIN' ? 'ADMIN' : 'PENGGUNA';
}

export const ambilSesi = cache(async (): Promise<SesiPengguna | null> => {
  const sesi = await auth.api.getSession({
    headers: await headers(),
  });

  if (!sesi?.user) {
    return null;
  }

  return {
    id: sesi.user.id,
    peran: petakanPeran(sesi.user.role),
    nama: sesi.user.name,
    email: sesi.user.email,
  };
});

export async function sesiWajib(): Promise<SesiPengguna> {
  const sesi = await ambilSesi();
  if (!sesi) {
    redirect('/masuk');
  }
  return sesi;
}
