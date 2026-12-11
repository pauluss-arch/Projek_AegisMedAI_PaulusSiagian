'use server';

import { isAPIError } from 'better-auth/api';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auth } from '../../lib/auth';

export type StateAuth = {
  error?: string;
} | undefined;

const SkemaDaftar = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(100, 'Nama maksimal 100 karakter.'),
  email: z.string().trim().email('Format email tidak valid.'),
  password: z
    .string()
    .min(8, 'Kata sandi minimal 8 karakter.')
    .max(128, 'Kata sandi maksimal 128 karakter.'),
});

const SkemaMasuk = SkemaDaftar.pick({
  email: true,
  password: true,
});

export async function daftar(_prevState: StateAuth, formData: FormData): Promise<StateAuth> {
  const parsed = SkemaDaftar.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Data pendaftaran tidak valid.',
    };
  }

  try {
    await auth.api.signUpEmail({
      body: parsed.data,
      headers: await headers(),
    });
  } catch (err) {
    if (isAPIError(err)) {
      return { error: err.message || 'Pendaftaran gagal.' };
    }
    throw err;
  }

  redirect('/dasbor');
}

export async function masuk(_prevState: StateAuth, formData: FormData): Promise<StateAuth> {
  const parsed = SkemaMasuk.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return { error: 'Email atau kata sandi salah.' };
  }

  try {
    await auth.api.signInEmail({
      body: parsed.data,
      headers: await headers(),
    });
  } catch (err) {
    if (isAPIError(err)) {
      return { error: 'Email atau kata sandi salah.' };
    }
    throw err;
  }

  redirect('/dasbor');
}

export async function keluar(): Promise<void> {
  await auth.api.signOut({
    headers: await headers(),
  });

  redirect('/masuk');
}
