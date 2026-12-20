import { securityMonitor } from '../src/security/securityMonitor';

export function catatKejadian(
  kejadian: string,
  detail: Record<string, unknown>,
): void {
  const { event, triggeredAlerts } = securityMonitor.record({
    eventType: kejadian,
    severity: (detail.severity as 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') ?? 'INFO',
    sourceIp: typeof detail.sourceIp === 'string' ? detail.sourceIp : undefined,
    userId: typeof detail.userId === 'string' ? detail.userId : undefined,
    route: typeof detail.route === 'string' ? detail.route : undefined,
    outcome:
      (detail.outcome as 'allowed' | 'denied' | 'blocked' | 'detected' | 'error') ??
      'detected',
    details: detail,
  });

  console.warn(JSON.stringify(event));

  for (const alert of triggeredAlerts) {
    console.error(JSON.stringify({ level: 'SECURITY_ALERT', ...alert }));
  }
}
