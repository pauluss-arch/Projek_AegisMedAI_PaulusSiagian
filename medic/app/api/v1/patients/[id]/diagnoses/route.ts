import { NextRequest, NextResponse } from 'next/server';
import db from '../../../../../../lib/db';
import { bacaSesi } from '../../../../../../lib/sesi';
import { validationProblem } from '../../../../../../src/lib/http/problem-details';
import { patientIdParamSchema } from '../../../../../../src/lib/validations/patient';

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
      include: {
        diagnoses: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!patient) {
      return problem(404, 'Not Found', 'Pasien tidak ditemukan.');
    }

    if (session.peran === 'pasien' &&
      session.pasienId !== patient.medicalRecordNum &&
      session.pasienId !== patient.id) {
      return problem(403, 'Forbidden', 'Anda tidak memiliki izin untuk melihat diagnosis pasien ini.');
    }

    return NextResponse.json({
      data: patient.diagnoses,
      meta: { patientId: patient.id, total: patient.diagnoses.length },
    }, { status: 200 });
  } catch (error) {
    console.error('[GET /api/v1/patients/[id]/diagnoses] Error:', error);
    return problem(500, 'Internal Server Error', 'Gagal mengambil diagnosis pasien.');
  }
}
