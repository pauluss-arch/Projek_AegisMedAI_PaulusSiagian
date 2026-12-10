import { createHmac } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import db from '../../../../lib/db';
import { bacaSesi } from '../../../../lib/sesi';
import {
  malformedJsonProblem,
  validationProblem,
  problemDetails,
} from '../../../../src/lib/http/problem-details';
import {
  patientApiPostSchema,
  patientCollectionQuerySchema,
} from '../../../../src/lib/validations/patient';

function pseudonymizeName(name: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('SESSION_SECRET must be configured with at least 32 bytes.');
  }

  const normalized = name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const digest = createHmac('sha256', secret).update(normalized).digest('hex');
  return `PAT-${digest}`;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const parsedQuery = patientCollectionQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries()),
  );

  if (!parsedQuery.success) {
    return problemDetails(
      400,
      'Invalid Query Parameters',
      'Query parameters tidak valid.',
      {
        instance: request.nextUrl.pathname,
        errors: parsedQuery.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'query',
          message: issue.message,
        })),
      },
    );
  }

  const {
    page,
    limit,
    gender,
    medicalRecordNum,
    isRareDisease,
    ageMin,
    ageMax,
  } = parsedQuery.data;

  const where: Prisma.PatientWhereInput = {
    ...(gender ? { gender } : {}),
    ...(medicalRecordNum ? { medicalRecordNum } : {}),
    ...(ageMin !== undefined || ageMax !== undefined
      ? {
          age: {
            ...(ageMin !== undefined ? { gte: ageMin } : {}),
            ...(ageMax !== undefined ? { lte: ageMax } : {}),
          },
        }
      : {}),
    ...(isRareDisease !== undefined
      ? { diagnoses: { some: { isRareDisease } } }
      : {}),
  };

  try {
    const [patients, total] = await db.$transaction([
      db.patient.findMany({
        where,
        include: { diagnoses: { orderBy: { createdAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.patient.count({ where }),
    ]);

    return NextResponse.json({
      data: patients,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }, { status: 200 });
  } catch (error) {
    console.error('[GET /api/v1/patients] Error:', error);
    return NextResponse.json(
      { type: 'about:blank', title: 'Internal Server Error', status: 500, detail: 'Gagal mengambil daftar pasien.' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await bacaSesi();
  if (!session) {
    return NextResponse.json(
      { type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Sesi autentikasi diperlukan.' },
      { status: 401 },
    );
  }
  if (session.peran !== 'dokter' && session.peran !== 'admin') {
    return NextResponse.json(
      { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Peran Anda tidak dapat membuat rekam medis.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return malformedJsonProblem(
      'Request body mengandung JSON yang tidak valid.',
      request.nextUrl.pathname,
    );
  }

  const parsed = patientApiPostSchema.safeParse(body);
  if (!parsed.success) {
    return validationProblem(
      parsed.error,
      'Data pasien tidak memenuhi aturan validasi.',
      request.nextUrl.pathname,
    );
  }

  const {
    medicalRecordNum,
    name,
    age,
    gender,
    eGFR,
    hasPenicillinAlg,
    diseaseName,
    icdCode,
    matchPercentage,
    isRareDisease,
    symptoms,
    prescribedDrug,
  } = parsed.data;

  try {
    const patient = await db.patient.create({
      data: {
        medicalRecordNum,
        name: pseudonymizeName(name),
        age,
        gender,
        eGFR,
        hasPenicillinAlg,
        diagnoses: {
          create: {
            diseaseName,
            icdCode,
            matchPercentage,
            isRareDisease,
            symptomsInput: symptoms,
            prescribedDrug,
          },
        },
      },
      include: { diagnoses: { orderBy: { createdAt: 'desc' } } },
    });

    revalidateTag('patients', 'max');
    return NextResponse.json({ data: patient }, {
      status: 201,
      headers: {
        Location: `/api/v1/patients/${patient.id}`,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        {
          type: 'about:blank',
          title: 'Conflict',
          status: 409,
          detail: 'Nomor rekam medis sudah digunakan.',
        },
        { status: 409 },
      );
    }

    console.error('[POST /api/v1/patients] Error:', error);
    return NextResponse.json(
      { type: 'about:blank', title: 'Internal Server Error', status: 500, detail: 'Gagal menyimpan pasien.' },
      { status: 500 },
    );
  }
}
