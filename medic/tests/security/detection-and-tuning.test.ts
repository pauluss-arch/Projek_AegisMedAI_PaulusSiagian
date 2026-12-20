import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detectInjectionPayload,
  SecurityMonitor,
  securityMonitor,
} from '../../src/security/securityMonitor';

const { mockBacaSesi } = vi.hoisted(() => ({
  mockBacaSesi: vi.fn(),
}));

vi.mock('../../lib/sesi', () => ({
  bacaSesi: mockBacaSesi,
}));

import { GET as getAlertsRoute } from '../../app/api/v1/security/alerts/route';

describe('Bagian B — Centralized Security Logging, Detection Rules & Rule Tuning', () => {
  let monitor: SecurityMonitor;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aegismed-sec-'));
    monitor = new SecurityMonitor({
      eventLogPath: path.join(tmpDir, 'events.jsonl'),
      alertLogPath: path.join(tmpDir, 'alerts.jsonl'),
      persistToDisk: true,
    });
    securityMonitor.reset();
    vi.clearAllMocks();
  });

  it('mencatat log terpusat JSONL dengan timestamp UTC ISO-8601 dan status clockSync', () => {
    const { event } = monitor.record({
      eventType: 'system.audit',
      severity: 'INFO',
      sourceIp: '10.10.0.5',
      userId: 'dokter@aegismed.test',
      route: '/api/v1/patients',
      outcome: 'allowed',
    });

    expect(event.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(event.clockSync).toBe('utc-ntp-synchronized');

    const lines = fs
      .readFileSync(path.join(tmpDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).eventId).toBe(event.eventId);
  });

  it('Skenario 1 (TP): RULE-01 memicu alert HIGH saat >= 5 login gagal dalam 60 detik untuk IP + akun sama', () => {
    const base = Date.now();
    let lastAlerts: ReturnType<SecurityMonitor['record']>['triggeredAlerts'] = [];

    for (let i = 0; i < 5; i++) {
      const res = monitor.record({
        eventType: 'auth.login.failed',
        severity: 'MEDIUM',
        sourceIp: '203.0.113.45',
        route: '/masuk',
        outcome: 'denied',
        details: { targetEmail: 'dokter.budi@rs.test' },
        timestampMs: base + i * 2000,
      });
      lastAlerts = res.triggeredAlerts;
    }

    expect(lastAlerts).toHaveLength(1);
    expect(lastAlerts[0].ruleId).toBe('RULE-01');
    expect(lastAlerts[0].severity).toBe('HIGH');
    expect(lastAlerts[0].evidenceEventIds).toHaveLength(5);
  });

  it('Tuning RULE-01 (FP Suppression): 5 dokter berbeda di NAT IP sama masing-masing salah ketik 1x tidak memicu alert', () => {
    const base = Date.now();
    for (let i = 0; i < 5; i++) {
      const res = monitor.record({
        eventType: 'auth.login.failed',
        severity: 'LOW',
        sourceIp: '10.20.1.5',
        route: '/masuk',
        outcome: 'denied',
        details: { targetEmail: `dokter${i}@rs.test` },
        timestampMs: base + i * 1000,
      });
      expect(res.triggeredAlerts).toHaveLength(0);
    }
  });

  it('Skenario 2 (TP): RULE-02 memicu alert HIGH saat >= 3 penolakan IDOR/RBAC dalam 60 detik', () => {
    const base = Date.now();
    let alertsCount = 0;

    for (let i = 0; i < 3; i++) {
      const res = monitor.record({
        eventType: 'authz.idor.denied',
        severity: 'MEDIUM',
        sourceIp: '198.51.100.77',
        userId: 'user-attacker-1',
        route: `/api/v1/patients/00000000-0000-4000-8000-00000000000${i}`,
        outcome: 'denied',
        timestampMs: base + i * 1500,
      });
      alertsCount += res.triggeredAlerts.length;
    }

    expect(alertsCount).toBe(1);
    expect(monitor.getAlerts()[0].ruleId).toBe('RULE-02');
  });

  it('Skenario 3 (TP) & Tuning RULE-03 (FP Suppression): mendeteksi XSS/SQLi namun loloskan teks klinis sah', () => {
    // True Positive: XSS & SQLi
    expect(detectInjectionPayload('<script>alert("xss")</script>')).toEqual({
      matched: true,
      category: 'xss',
    });
    expect(detectInjectionPayload("' OR 1=1--")).toEqual({
      matched: true,
      category: 'sqli',
    });

    const tp = monitor.record({
      eventType: 'input.injection.detected',
      severity: 'HIGH',
      sourceIp: '203.0.113.99',
      route: '/api/v1/items',
      outcome: 'detected',
      details: { category: 'sqli' },
    });
    expect(tp.triggeredAlerts).toHaveLength(1);
    expect(tp.triggeredAlerts[0].ruleId).toBe('RULE-03');

    // False Positive Suppression: catatan klinis sah dengan '<', '>', dan kata 'selected'
    expect(
      detectInjectionPayload(
        'Pasien dengan pH < 7.35 dan WBC > 12000; patient selected for antibiotic therapy',
      ),
    ).toEqual({
      matched: false,
      category: null,
    });
  });

  it('Skenario 4 (TP): RULE-05 memicu alert CRITICAL segera saat tanda tangan digital dimanipulasi', () => {
    const res = monitor.record({
      eventType: 'crypto.signature.tamper_detected',
      severity: 'CRITICAL',
      sourceIp: '192.0.2.55',
      userId: 'apoteker@rs.test',
      route: '/api/v1/diagnoses/11111111-1111-4111-8111-111111111111/verify',
      outcome: 'detected',
      details: { reason: 'signature_mismatch' },
    });

    expect(res.triggeredAlerts).toHaveLength(1);
    expect(res.triggeredAlerts[0].ruleId).toBe('RULE-05');
    expect(res.triggeredAlerts[0].severity).toBe('CRITICAL');
  });

  it('Endpoint GET /api/v1/security/alerts menegakkan RBAC (401 anonim, 403 pasien, 200 admin)', async () => {
    mockBacaSesi.mockResolvedValueOnce(null);
    const unauthRes = await getAlertsRoute(
      new NextRequest('http://localhost:3000/api/v1/security/alerts'),
    );
    expect(unauthRes.status).toBe(401);

    mockBacaSesi.mockResolvedValueOnce({
      namaPengguna: 'pasien@rs.test',
      peran: 'pasien',
      kedaluwarsa: Math.floor(Date.now() / 1000) + 3600,
    });
    const forbiddenRes = await getAlertsRoute(
      new NextRequest('http://localhost:3000/api/v1/security/alerts'),
    );
    expect(forbiddenRes.status).toBe(403);

    securityMonitor.record({
      eventType: 'crypto.signature.tamper_detected',
      severity: 'CRITICAL',
      sourceIp: '127.0.0.1',
      userId: 'admin@rs.test',
      route: '/api/v1/diagnoses/verify',
    });

    mockBacaSesi.mockResolvedValueOnce({
      namaPengguna: 'admin@rs.test',
      peran: 'admin',
      kedaluwarsa: Math.floor(Date.now() / 1000) + 3600,
    });
    const okRes = await getAlertsRoute(
      new NextRequest('http://localhost:3000/api/v1/security/alerts'),
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.clockSync).toBe('utc-ntp-synchronized');
    expect(body.alerts).toHaveLength(1);
  });
});
