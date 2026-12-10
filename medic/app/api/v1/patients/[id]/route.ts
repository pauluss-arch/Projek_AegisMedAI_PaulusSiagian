import { revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import db from '../../../../../lib/db';
import { bacaSesi } from '../../../../../lib/sesi';
import {
  malformedJsonProblem,
  validationProblem,
} from '../../../../../src/lib/http/problem-details';
import {
  patientApiPatchSchema,
  patientIdParamSchema,
} from '../../../../../src/lib/validations/patient';

type RouteContext = {
  params: Promise<{ id: string }>;
};

function problem(status: number, title: string, detail: string): NextResponse {
  return NextResponse.json(
    { type: 'about:blank', title, status, detail },
    {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  );
}

export async function GET(_request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const parsedParams = patientIdParamSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return validationProblem(parsedParams.error, 'Patient ID tidak valid.', '/api/v1/patients');
  }

  const session = await bacaSesi();
  if (!session) {
    return problem(401, 'Unauthorized', 'Sesi autentikasi diperlukan.');
  }

  try {
    const patient = await db.patient.findUnique({
      where: { id: parsedParams.data.id },
      include: { diagnoses: { orderBy: { createdAt: 'desc' } } },
    });

    if (!patient) {
      return problem(404, 'Not Found', 'Pasien tidak ditemukan.');
    }

    if (session.peran === 'pasien' &&
      session.pasienId !== patient.medicalRecordNum &&
      session.pasienId !== patient.id) {
      return problem(403, 'Forbidden', 'Anda tidak memiliki izin untuk melihat pasien ini.');
    }

    return NextResponse.json({ data: patient }, { status: 200 });
  } catch (error) {
    console.error('[GET /api/v1/patients/[id]] Error:', error);
    return problem(500, 'Internal Server Error', 'Gagal mengambil detail pasien.');
  }
}

export async function PATCH(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const parsedParams = patientIdParamSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return validationProblem(parsedParams.error, 'Patient ID tidak valid.', '/api/v1/patients');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return malformedJsonProblem(
      'Request body mengandung JSON yang tidak valid.',
      `/api/v1/patients/${parsedParams.data.id}`,
    );
  }

  const parsedBody = patientApiPatchSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationProblem(
      parsedBody.error,
      'Data perubahan pasien tidak memenuhi aturan validasi.',
      `/api/v1/patients/${parsedParams.data.id}`,
    );
  }

  const session = await bacaSesi();
  if (!session) {
    return problem(401, 'Unauthorized', 'Sesi autentikasi diperlukan.');
  }
  if (session.peran === 'pasien') {
    return problem(403, 'Forbidden', 'Pasien tidak diizinkan mengubah rekam medis.');
  }

  try {
    const patient = await db.patient.update({
      where: { id: parsedParams.data.id },
      data: parsedBody.data,
      include: { diagnoses: { orderBy: { createdAt: 'desc' } } },
    });

    revalidateTag('patients', 'max');
    return NextResponse.json({ data: patient }, { status: 200 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return problem(404, 'Not Found', 'Pasien tidak ditemukan.');
    }

    console.error('[PATCH /api/v1/patients/[id]] Error:', error);
    return problem(500, 'Internal Server Error', 'Gagal memperbarui pasien.');
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const parsedParams = patientIdParamSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return validationProblem(parsedParams.error, 'Patient ID tidak valid.', '/api/v1/patients');
  }

  const session = await bacaSesi();
  if (!session) {
    return problem(401, 'Unauthorized', 'Sesi autentikasi diperlukan.');
  }
  if (session.peran !== 'admin') {
    return problem(403, 'Forbidden', 'Hanya admin yang dapat menghapus rekam medis.');
  }

  try {
    await db.patient.delete({
      where: { id: parsedParams.data.id },
    });

    revalidateTag('patients', 'max');
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        return problem(404, 'Not Found', 'Pasien tidak ditemukan.');
      }
      if (error.code === 'P2003' || error.code === 'P2014') {
        return problem(409, 'Conflict', 'Pasien tidak dapat dihapus karena masih memiliki hubungan yang dibutuhkan.');
      }
    }

    console.error('[DELETE /api/v1/patients/[id]] Error:', error);
    return problem(500, 'Internal Server Error', 'Gagal menghapus pasien.');
  }
}
