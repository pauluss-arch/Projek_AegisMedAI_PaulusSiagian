import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { catatKejadian } from '../../../../../../lib/audit';
import db from '../../../../../../lib/db';
import { bacaSesi } from '../../../../../../lib/sesi';
import { verifyDiagnosisSignature } from '../../../../../../src/crypto/diagnosisSignature';
import { problem, problemDetails } from '../../../../../../src/lib/http/problem-details';

const diagnosisIdSchema = z.string().uuid('ID diagnosis tidak valid.');

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await bacaSesi();
  if (!session) {
    return problem(401, 'Unauthorized', 'Sesi autentikasi diperlukan untuk verifikasi tanda tangan.');
  }

  const { id } = await context.params;
  const parsedId = diagnosisIdSchema.safeParse(id);
  if (!parsedId.success) {
    return problemDetails(400, 'Invalid Diagnosis ID', 'Parameter ID diagnosis harus berupa UUID yang valid.', {
      instance: request.nextUrl.pathname,
    });
  }

  const record = await db.diagnosisRecord.findUnique({
    where: { id: parsedId.data },
    select: {
      id: true,
      patientId: true,
      diseaseName: true,
      icdCode: true,
      matchPercentage: true,
      isRareDisease: true,
      prescribedDrug: true,
      digitalSignature: true,
      createdAt: true,
    },
  });

  if (!record) {
    return problem(404, 'Not Found', 'Rekam diagnosis tidak ditemukan.');
  }

  if (session.peran === 'pasien' && session.pasienId !== record.patientId) {
    catatKejadian('authz.idor.denied', {
      severity: 'MEDIUM',
      userId: session.namaPengguna,
      route: request.nextUrl.pathname,
      outcome: 'denied',
      targetPatientId: record.patientId,
    });
    return problem(403, 'Forbidden', 'Anda tidak memiliki izin mengakses verifikasi diagnosis pasien lain.');
  }

  const verification = verifyDiagnosisSignature(
    {
      diagnosisId: record.id,
      patientId: record.patientId,
      recordedAt: record.createdAt.toISOString(),
      diseaseName: record.diseaseName,
      icdCode: record.icdCode,
      matchPercentage: record.matchPercentage,
      isRareDisease: record.isRareDisease,
      prescribedDrug: record.prescribedDrug,
    },
    record.digitalSignature,
  );

  if (!verification.valid) {
    catatKejadian('crypto.signature.tamper_detected', {
      severity: 'CRITICAL',
      userId: session.namaPengguna,
      route: request.nextUrl.pathname,
      outcome: 'detected',
      diagnosisId: record.id,
      reason: verification.status,
    });
  }

  return NextResponse.json(
    {
      diagnosisId: record.id,
      patientId: record.patientId,
      ...verification,
    },
    { status: 200 },
  );
}
