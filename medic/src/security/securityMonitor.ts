import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type SecuritySeverity = 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type SecurityEventType =
  | 'auth.login.failed'
  | 'auth.login.success'
  | 'authz.idor.denied'
  | 'authz.rbac.denied'
  | 'input.injection.detected'
  | 'http.rate_limit.exceeded'
  | 'crypto.signature.tamper_detected'
  | 'crypto.key.revoked_access'
  | 'system.audit';

export interface SecurityEventInput {
  eventType: SecurityEventType | string;
  severity?: SecuritySeverity;
  sourceIp?: string;
  userId?: string;
  route?: string;
  outcome?: 'allowed' | 'denied' | 'blocked' | 'detected' | 'error';
  details?: Record<string, unknown>;
  timestampMs?: number;
}

export interface SecurityEventRecord {
  eventId: string;
  timestamp: string;
  clockSync: string;
  service: string;
  eventType: string;
  severity: SecuritySeverity;
  sourceIp: string;
  userId: string;
  route: string;
  outcome: string;
  details: Record<string, unknown>;
}

export interface SecurityAlert {
  alertId: string;
  ruleId: string;
  ruleName: string;
  severity: SecuritySeverity;
  timestamp: string;
  clockSync: string;
  mitreOrStride: string;
  summary: string;
  evidenceEventIds: string[];
  sourceIp: string;
  userId: string;
  status: 'OPEN' | 'CONTAINED' | 'RESOLVED';
}

export interface MonitorOptions {
  eventLogPath?: string;
  alertLogPath?: string;
  persistToDisk?: boolean;
}

const DEFAULT_EVENT_LOG = path.join(process.cwd(), 'logs', 'security-events.jsonl');
const DEFAULT_ALERT_LOG = path.join(process.cwd(), 'logs', 'security-alerts.jsonl');

// Pola injeksi yang sudah di-tuning (mengurangi false positive pada catatan klinis)
const XSS_PATTERNS: RegExp[] = [
  /<\s*script\b[^>]*>/i,
  /<\s*(?:img|svg|iframe|body|object|embed)\b[^>]*\bon[a-z]+\s*=/i,
  /\bon(?:error|load|click|mouseover|focus)\s*=\s*['"]?[^'"\s>]+/i,
  /javascript\s*:/i,
];

const SQLI_PATTERNS: RegExp[] = [
  /['"]\s*(?:or|and)\s+(?:\d+\s*=\s*\d+|['"][^'"]*['"]\s*=\s*['"][^'"]*['"])/i,
  /\bunion\s+(?:all\s+)?select\b/i,
  /['"]\s*;\s*(?:drop|delete|alter|insert|update)\s+/i,
  /['"]\s*--\s*$/i,
];

export function detectInjectionPayload(input: string): {
  matched: boolean;
  category: 'xss' | 'sqli' | null;
} {
  if (!input || typeof input !== 'string') {
    return { matched: false, category: null };
  }
  for (const rx of XSS_PATTERNS) {
    if (rx.test(input)) {
      return { matched: true, category: 'xss' };
    }
  }
  for (const rx of SQLI_PATTERNS) {
    if (rx.test(input)) {
      return { matched: true, category: 'sqli' };
    }
  }
  return { matched: false, category: null };
}

function appendJsonLine(filePath: string, payload: unknown): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.appendFileSync(filePath, `${JSON.stringify(payload)}\n`, 'utf8');
  } catch {
    // Tetap lanjutkan jika filesystem read-only saat unit test atau lingkungan terbatas
  }
}

export class SecurityMonitor {
  private events: SecurityEventRecord[] = [];
  private alerts: SecurityAlert[] = [];
  private loginFailures = new Map<string, { ts: number; eventId: string }[]>();
  private idorDenials = new Map<string, { ts: number; eventId: string }[]>();
  private rateLimitHits = new Map<string, { ts: number; eventId: string }[]>();
  private eventLogPath: string;
  private alertLogPath: string;
  private persistToDisk: boolean;

  constructor(options: MonitorOptions = {}) {
    this.eventLogPath =
      options.eventLogPath ?? process.env.SECURITY_LOG_PATH ?? DEFAULT_EVENT_LOG;
    this.alertLogPath =
      options.alertLogPath ?? process.env.SECURITY_ALERT_LOG_PATH ?? DEFAULT_ALERT_LOG;
    this.persistToDisk = options.persistToDisk ?? process.env.NODE_ENV !== 'test';
  }

  public record(input: SecurityEventInput): {
    event: SecurityEventRecord;
    triggeredAlerts: SecurityAlert[];
  } {
    const nowMs = input.timestampMs ?? Date.now();
    const timestamp = new Date(nowMs).toISOString();
    const clockSync = process.env.CLOCK_SYNC_SOURCE ?? 'utc-ntp-synchronized';

    const event: SecurityEventRecord = {
      eventId: randomUUID(),
      timestamp,
      clockSync,
      service: 'aegismed-ai',
      eventType: input.eventType,
      severity: input.severity ?? 'INFO',
      sourceIp: input.sourceIp ?? 'unknown',
      userId: input.userId ?? 'anonymous',
      route: input.route ?? 'internal',
      outcome: input.outcome ?? 'detected',
      details: input.details ?? {},
    };

    this.events.push(event);
    if (this.events.length > 1000) {
      this.events.shift();
    }

    if (this.persistToDisk) {
      appendJsonLine(this.eventLogPath, event);
    }

    const triggeredAlerts = this.evaluateRules(event, nowMs);
    for (const alert of triggeredAlerts) {
      this.alerts.push(alert);
      if (this.alerts.length > 500) {
        this.alerts.shift();
      }
      if (this.persistToDisk) {
        appendJsonLine(this.alertLogPath, alert);
      }
    }

    return { event, triggeredAlerts };
  }

  private evaluateRules(event: SecurityEventRecord, nowMs: number): SecurityAlert[] {
    const alerts: SecurityAlert[] = [];

    // RULE-01: Brute-Force Login (Tuned: korelasi sourceIp + targetEmail dalam window 60s)
    if (event.eventType === 'auth.login.success') {
      const target = String(event.details.targetEmail ?? event.userId);
      this.loginFailures.delete(`${event.sourceIp}::${target}`);
    } else if (event.eventType === 'auth.login.failed') {
      const target = String(event.details.targetEmail ?? event.userId);
      const key = `${event.sourceIp}::${target}`;
      const windowMs = 60_000;
      const list = (this.loginFailures.get(key) ?? []).filter(
        (item) => nowMs - item.ts <= windowMs,
      );
      list.push({ ts: nowMs, eventId: event.eventId });
      this.loginFailures.set(key, list);

      if (list.length >= 5) {
        alerts.push({
          alertId: randomUUID(),
          ruleId: 'RULE-01',
          ruleName: 'Brute-Force Login / Credential Stuffing',
          severity: 'HIGH',
          timestamp: event.timestamp,
          clockSync: event.clockSync,
          mitreOrStride: 'T09 / R03 (Account Takeover)',
          summary: `Terdeteksi ${list.length} percobaan login gagal dalam 60 detik untuk akun ${target} dari IP ${event.sourceIp}.`,
          evidenceEventIds: list.map((i) => i.eventId),
          sourceIp: event.sourceIp,
          userId: target,
          status: 'OPEN',
        });
        // Reset setelah alert agar tidak spam duplikat untuk batch yang sama
        this.loginFailures.delete(key);
      }
    }

    // RULE-02: IDOR / Unauthorized Access Probing (>= 3 penolakan dalam 60s per aktor/IP)
    if (event.eventType === 'authz.idor.denied' || event.eventType === 'authz.rbac.denied') {
      const actorKey =
        event.userId !== 'anonymous' ? `user:${event.userId}` : `ip:${event.sourceIp}`;
      const windowMs = 60_000;
      const list = (this.idorDenials.get(actorKey) ?? []).filter(
        (item) => nowMs - item.ts <= windowMs,
      );
      list.push({ ts: nowMs, eventId: event.eventId });
      this.idorDenials.set(actorKey, list);

      if (list.length >= 3) {
        alerts.push({
          alertId: randomUUID(),
          ruleId: 'RULE-02',
          ruleName: 'IDOR / Privilege Escalation Probing',
          severity: 'HIGH',
          timestamp: event.timestamp,
          clockSync: event.clockSync,
          mitreOrStride: 'T06 / R01 (Elevation of Privilege & PHI Disclosure)',
          summary: `Terdeteksi ${list.length} penolakan otorisasi beruntun dalam 60 detik oleh ${actorKey} pada ${event.route}.`,
          evidenceEventIds: list.map((i) => i.eventId),
          sourceIp: event.sourceIp,
          userId: event.userId,
          status: 'OPEN',
        });
        this.idorDenials.delete(actorKey);
      }
    }

    // RULE-03: Payload Injection (XSS / SQLi)
    if (event.eventType === 'input.injection.detected') {
      alerts.push({
        alertId: randomUUID(),
        ruleId: 'RULE-03',
        ruleName: 'XSS / SQL Injection Payload Probing',
        severity: 'HIGH',
        timestamp: event.timestamp,
        clockSync: event.clockSync,
        mitreOrStride: 'R05 / T06 (Injection Attack)',
        summary: `Payload injeksi (${String(event.details.category ?? 'unknown')}) terdeteksi dan diblokir pada ${event.route}.`,
        evidenceEventIds: [event.eventId],
        sourceIp: event.sourceIp,
        userId: event.userId,
        status: 'OPEN',
      });
    }

    // RULE-04: API Rate-Limit Flood / DoS Burst (>= 3 hit rate limit dalam 30s)
    if (event.eventType === 'http.rate_limit.exceeded') {
      const windowMs = 30_000;
      const list = (this.rateLimitHits.get(event.sourceIp) ?? []).filter(
        (item) => nowMs - item.ts <= windowMs,
      );
      list.push({ ts: nowMs, eventId: event.eventId });
      this.rateLimitHits.set(event.sourceIp, list);

      if (list.length >= 3) {
        alerts.push({
          alertId: randomUUID(),
          ruleId: 'RULE-04',
          ruleName: 'API Rate-Limit Flood / DoS Burst',
          severity: 'MEDIUM',
          timestamp: event.timestamp,
          clockSync: event.clockSync,
          mitreOrStride: 'R04 / T05 (Denial of Service)',
          summary: `IP ${event.sourceIp} melampaui batas laju API sebanyak ${list.length} kali dalam 30 detik.`,
          evidenceEventIds: list.map((i) => i.eventId),
          sourceIp: event.sourceIp,
          userId: event.userId,
          status: 'OPEN',
        });
        this.rateLimitHits.delete(event.sourceIp);
      }
    }

    // RULE-05: Cryptographic Signature Tampering / Revoked Key Access
    if (
      event.eventType === 'crypto.signature.tamper_detected' ||
      event.eventType === 'crypto.key.revoked_access'
    ) {
      alerts.push({
        alertId: randomUUID(),
        ruleId: 'RULE-05',
        ruleName: 'Clinical Signature Tampering / Revoked Key Misuse',
        severity: 'CRITICAL',
        timestamp: event.timestamp,
        clockSync: event.clockSync,
        mitreOrStride: 'R02 / T08 (Prescription Integrity Tampering)',
        summary: `Anomali integritas kriptografi (${event.eventType}) terdeteksi pada ${event.route}.`,
        evidenceEventIds: [event.eventId],
        sourceIp: event.sourceIp,
        userId: event.userId,
        status: 'OPEN',
      });
    }

    return alerts;
  }

  public getEvents(limit = 50): SecurityEventRecord[] {
    return this.events.slice(-limit);
  }

  public getAlerts(limit = 50): SecurityAlert[] {
    return this.alerts.slice(-limit);
  }

  public reset(): void {
    this.events = [];
    this.alerts = [];
    this.loginFailures.clear();
    this.idorDenials.clear();
    this.rateLimitHits.clear();
  }
}

const globalForMonitor = globalThis as unknown as {
  __aegismedSecurityMonitor?: SecurityMonitor;
};

export const securityMonitor =
  globalForMonitor.__aegismedSecurityMonitor ?? new SecurityMonitor();

if (process.env.NODE_ENV !== 'production') {
  globalForMonitor.__aegismedSecurityMonitor = securityMonitor;
}
