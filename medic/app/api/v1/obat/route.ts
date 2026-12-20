import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ambilInfoObat } from '../../../../lib/eksternal/obat';
import { problem, validationProblem } from '../../../../src/lib/http/problem-details';

const queryObatSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(2, 'Nama obat minimal 2 karakter.')
    .max(60, 'Nama obat maksimal 60 karakter.')
    .regex(/^[a-zA-Z0-9\s-]+$/, 'Nama obat hanya boleh berisi huruf, angka, spasi, atau tanda hubung.')
    .default('amoxicillin'),
});

export async function GET(request: NextRequest): Promise<Response> {
  const rawNama = request.nextUrl.searchParams.get('nama');
  const parsed = queryObatSchema.safeParse({
    nama: rawNama === null ? undefined : rawNama,
  });

  if (!parsed.success) {
    return validationProblem(
      parsed.error,
      'Parameter nama obat tidak valid.',
      '/api/v1/obat',
    );
  }

  const infoObat = await ambilInfoObat(parsed.data.nama);

  if (!infoObat) {
    return problem(
      503,
      'Service Unavailable',
      'Layanan referensi obat OpenFDA belum dapat dihubungi atau data obat tidak ditemukan. Coba lagi beberapa saat.',
    );
  }

  return Response.json(infoObat, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
