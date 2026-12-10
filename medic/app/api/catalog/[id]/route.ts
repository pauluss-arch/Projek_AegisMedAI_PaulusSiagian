// app/api/catalog/[id]/route.ts — REST API Handler untuk Item Spesifik
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import db from '../../../../lib/db';

type RouteContext = {
  params: Promise<{ id: string }>;
};

const patchItemSchema = z.object({
  aktif: z.boolean(),
}).strict();

// ── GET /api/catalog/[id] — Ambil satu item ─────────────────────────────────
export async function GET(_req: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  try {
    const item = await db.catalogItem.findUnique({ where: { id } });
    if (!item) {
      return NextResponse.json(
        { success: false, message: 'Item katalog tidak ditemukan.' },
        { status: 404 },
      );
    }
    return NextResponse.json({ success: true, data: item }, { status: 200 });
  } catch (error) {
    console.error('[GET /api/catalog/[id]] Error:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal mengambil detail item.' },
      { status: 500 },
    );
  }
}

// ── PATCH /api/catalog/[id] — Perbarui status item ────────────────────────────
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  try {
    const sesi = await (await import('../../../../lib/sesi')).bacaSesi();
    if (!sesi) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak (401 Unauthorized): Sesi autentikasi diperlukan.' },
        { status: 401 },
      );
    }
    if (sesi.peran !== 'admin') {
      return NextResponse.json(
        { success: false, message: `Akses ditolak (403 Forbidden): Peran '${sesi.peran}' tidak berwenang memperbarui item katalog.` },
        { status: 403 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: 'Body request harus berupa JSON yang valid.' },
        { status: 400 },
      );
    }

    const parsed = patchItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: 'Data perubahan tidak valid.', errors: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const item = await db.catalogItem.update({
      where: { id },
      data: parsed.data,
    });

    revalidateTag('catalog-item', 'max');
    return NextResponse.json({ success: true, data: item }, { status: 200 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json(
        { success: false, message: 'Item katalog tidak ditemukan.' },
        { status: 404 },
      );
    }

    console.error('[PATCH /api/catalog/[id]] Error:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal memperbarui item katalog.' },
      { status: 500 },
    );
  }
}

// ── DELETE /api/catalog/[id] — Hapus item ────────────────────────────────────
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  try {
    const sesi = await (await import('../../../../lib/sesi')).bacaSesi();
    if (!sesi) {
      return NextResponse.json(
        { success: false, message: 'Akses ditolak (401 Unauthorized): Sesi autentikasi diperlukan.' },
        { status: 401 },
      );
    }
    if (sesi.peran !== 'admin') {
      return NextResponse.json(
        { success: false, message: `Akses ditolak (403 Forbidden): Peran '${sesi.peran}' tidak berwenang menghapus item katalog.` },
        { status: 403 },
      );
    }

    const existing = await db.catalogItem.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, message: 'Item katalog tidak ditemukan.' },
        { status: 404 },
      );
    }

    await db.catalogItem.delete({ where: { id } });
    revalidateTag('catalog-item', 'max');
    return NextResponse.json(
      { success: true, message: 'Item katalog berhasil dihapus dari database.' },
      { status: 200 },
    );
  } catch (error) {
    console.error('[DELETE /api/catalog/[id]] Error:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menghapus item dari database.' },
      { status: 500 },
    );
  }
}

