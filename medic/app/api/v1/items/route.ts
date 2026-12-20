import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { cariItemPublik } from '../../../../lib/dal/item';
import { validationProblem } from '../../../../src/lib/http/problem-details';

const SkemaCari = z.object({
  q: z.string().trim().max(50).optional().default(''),
});

export async function GET(request: NextRequest) {
  const parsed = SkemaCari.safeParse({
    q: request.nextUrl.searchParams.get('q') ?? undefined,
  });

  if (!parsed.success) {
    return validationProblem(parsed.error, 'Parameter pencarian tidak valid.', request.nextUrl.pathname);
  }

  const items = await cariItemPublik(parsed.data.q);
  return NextResponse.json(items, { status: 200 });
}
