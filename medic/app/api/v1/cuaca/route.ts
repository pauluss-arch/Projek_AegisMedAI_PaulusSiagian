import { ambilCuaca } from '../../../../lib/eksternal/cuaca';
import { problem } from '../../../../src/lib/http/problem-details';

export async function GET(): Promise<Response> {
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return problem(
      503,
      'Service Unavailable',
      'Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.',
    );
  }

  return Response.json(cuaca, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
