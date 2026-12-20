import { NextRequest, NextResponse } from 'next/server';
import { bacaSesi } from '../../../../../lib/sesi';
import { securityMonitor } from '../../../../../src/security/securityMonitor';
import { problem } from '../../../../../src/lib/http/problem-details';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await bacaSesi();
  if (!session) {
    return problem(401, 'Unauthorized', 'Autentikasi diperlukan untuk melihat log peringatan keamanan.');
  }

  if (session.peran !== 'admin' && session.peran !== 'dokter') {
    return problem(403, 'Forbidden', 'Hanya admin atau dokter yang berwenang mengakses monitoring keamanan.');
  }

  const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? '50');
  const limit = Number.isFinite(limitParam) && limitParam > 0 && limitParam <= 200 ? limitParam : 50;

  return NextResponse.json(
    {
      clockSync: process.env.CLOCK_SYNC_SOURCE ?? 'utc-ntp-synchronized',
      serverTimeUtc: new Date().toISOString(),
      alerts: securityMonitor.getAlerts(limit),
      recentEvents: securityMonitor.getEvents(limit),
    },
    { status: 200 },
  );
}
