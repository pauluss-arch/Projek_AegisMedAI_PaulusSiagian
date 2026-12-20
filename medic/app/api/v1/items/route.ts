import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { catatKejadian } from '../../../../lib/audit';
import { cariItemPublik } from '../../../../lib/dal/item';
import { validationProblem } from '../../../../src/lib/http/problem-details';
import { detectInjectionPayload } from '../../../../src/security/securityMonitor';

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

  const injection = detectInjectionPayload(parsed.data.q);
  if (injection.matched) {
    const sourceIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      request.headers.get('x-real-ip') ??
      '127.0.0.1';
    catatKejadian('input.injection.detected', {
      severity: 'HIGH',
      sourceIp,
      route: request.nextUrl.pathname,
      outcome: 'detected',
      category: injection.category,
      sample: parsed.data.q.slice(0, 64),
    });
  }

  const items = await cariItemPublik(parsed.data.q);
  return NextResponse.json(items, { status: 200 });
}
