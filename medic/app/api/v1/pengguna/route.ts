import { NextResponse } from 'next/server';
import { ambilSesi } from '../../../../lib/dal';
import db from '../../../../lib/db';
import { boleh } from '../../../../lib/otorisasi';
import { problem } from '../../../../src/lib/http/problem-details';

export async function GET() {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, 'Unauthorized', 'Autentikasi diperlukan.');
  }

  if (!boleh(p, 'pengguna:lihat')) {
    return problem(403, 'Forbidden', 'Hanya ADMIN yang berhak melihat daftar pengguna.');
  }

  const users = await db.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  return NextResponse.json({ data: users }, { status: 200 });
}
