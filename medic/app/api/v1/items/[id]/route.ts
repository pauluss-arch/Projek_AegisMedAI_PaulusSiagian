import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { catatKejadian } from '../../../../../lib/audit';
import { ambilSesi } from '../../../../../lib/dal';
import db from '../../../../../lib/db';
import { hapusItemMilik } from '../../../../../lib/layanan/item';
import { cakupanItem } from '../../../../../lib/otorisasi';
import { malformedJsonProblem, problem, problemDetails, validationProblem } from '../../../../../src/lib/http/problem-details';

const SkemaId = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9_-]+$/i);

const SkemaPatchItem = z
  .strictObject({
    judul: z.string().trim().min(3).max(100).optional(),
    deskripsi: z.string().trim().min(10).max(1000).optional(),
    kategori: z.string().trim().min(1).max(50).optional(),
    catatan: z.string().trim().max(500).nullable().optional(),
    aktif: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Minimal satu field harus diisi untuk pembaruan.',
  });

type RouteContext = {
  params: Promise<{ id: string }>;
};

function validasiId(rawId: string): string | null {
  const parsed = SkemaId.safeParse(rawId);
  return parsed.success ? parsed.data : null;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, 'Unauthorized', 'Autentikasi diperlukan.');
  }

  const { id: rawId } = await context.params;
  const id = validasiId(rawId);
  if (!id) {
    return problem(400, 'Bad Request', 'Parameter id item tidak valid.');
  }

  const item = await db.catalogItem.findFirst({
    where: {
      id,
      ...cakupanItem(p),
    },
  });

  if (!item) {
    return problem(404, 'Not Found', 'Item tidak ditemukan.');
  }

  return NextResponse.json({ data: item }, { status: 200 });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, 'Unauthorized', 'Autentikasi diperlukan.');
  }

  const { id: rawId } = await context.params;
  const idParsed = SkemaId.safeParse(rawId);
  if (!idParsed.success) {
    return problemDetails(422, 'Validation Error', 'Parameter id item tidak valid.', {
      instance: request.nextUrl.pathname,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return malformedJsonProblem('Body JSON tidak valid.', request.nextUrl.pathname);
  }

  const parsed = SkemaPatchItem.safeParse(body);
  if (!parsed.success) {
    return validationProblem(parsed.error, 'Data pembaruan item tidak valid.', request.nextUrl.pathname);
  }

  const cakupan = p.peran === 'ADMIN' ? {} : { pemilikId: p.id };

  const hasil = await db.catalogItem.updateMany({
    where: {
      id: idParsed.data,
      ...cakupan,
    },
    data: parsed.data,
  });

  if (hasil.count === 0) {
    catatKejadian('akses_ditolak', {
      userId: p.id,
      itemId: idParsed.data,
      rute: 'PATCH /api/v1/items/[id]',
    });
    return problem(404, 'Not Found', 'Item tidak ditemukan.');
  }

  const item = await db.catalogItem.findFirst({
    where: {
      id: idParsed.data,
      ...cakupan,
    },
  });

  return NextResponse.json({ data: item }, { status: 200 });
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, 'Unauthorized', 'Autentikasi diperlukan.');
  }

  const { id: rawId } = await context.params;
  const id = validasiId(rawId);
  if (!id) {
    return problem(400, 'Bad Request', 'Parameter id item tidak valid.');
  }

  const hasil = await hapusItemMilik(p, id);
  if (hasil.count === 0) {
    return problem(404, 'Not Found', 'Item tidak ditemukan.');
  }

  return new NextResponse(null, { status: 204 });
}
