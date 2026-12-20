/**
 * Skrip Demonstrasi Bagian B (sec-0.3) — Reproducible Attack Detection Demo
 *
 * Menjalankan 3+ skenario serangan + 1 uji false-positive suppression
 * dan menulis log terpusat ke:
 *   - logs/security-events.jsonl
 *   - logs/security-alerts.jsonl
 *
 * Jalankan ulang kapan saja saat demonstrasi:
 *   npm run demo:sec
 */

import path from 'node:path';
import {
  detectInjectionPayload,
  SecurityMonitor,
} from '../src/security/securityMonitor';

function main() {
  const eventLogPath = path.join(process.cwd(), 'logs', 'security-events.jsonl');
  const alertLogPath = path.join(process.cwd(), 'logs', 'security-alerts.jsonl');

  const monitor = new SecurityMonitor({
    eventLogPath,
    alertLogPath,
    persistToDisk: true,
  });

  console.log('=== DEMO DETEKSI SERANGAN TERPUSAT AEGISMED AI (sec-0.3) ===');
  console.log(`Waktu Server (UTC) : ${new Date().toISOString()}`);
  console.log(`Log Event Terpusat : ${eventLogPath}`);
  console.log(`Log Alert Terpusat : ${alertLogPath}\n`);

  // Skenario 1: Brute-Force Login (RULE-01)
  console.log('[Skenario 1] Simulasi Brute-Force Login (5x gagal dalam < 60 detik)...');
  for (let i = 1; i <= 5; i++) {
    const res = monitor.record({
      eventType: 'auth.login.failed',
      severity: 'MEDIUM',
      sourceIp: '203.0.113.45',
      route: '/masuk',
      outcome: 'denied',
      details: { targetEmail: 'dokter.ani@aegismed.test', attempt: i },
    });
    if (res.triggeredAlerts.length > 0) {
      console.log('  -> ALERT TERPICU:', JSON.stringify(res.triggeredAlerts[0]));
    }
  }

  // Skenario 2: IDOR Probing (RULE-02)
  console.log('\n[Skenario 2] Simulasi IDOR / Resource Enumeration (3x akses ditolak)...');
  for (let i = 1; i <= 3; i++) {
    const res = monitor.record({
      eventType: 'authz.idor.denied',
      severity: 'MEDIUM',
      sourceIp: '198.51.100.77',
      userId: 'user-budi-demo',
      route: `/api/v1/patients/00000000-0000-4000-8000-00000000000${i}`,
      outcome: 'denied',
    });
    if (res.triggeredAlerts.length > 0) {
      console.log('  -> ALERT TERPICU:', JSON.stringify(res.triggeredAlerts[0]));
    }
  }

  // Skenario 3: Payload Injection XSS / SQLi (RULE-03)
  console.log('\n[Skenario 3] Simulasi Payload Injection (<script>alert(1)</script>)...');
  const xssSample = '<script>alert(1)</script>';
  const inj = detectInjectionPayload(xssSample);
  if (inj.matched) {
    const res = monitor.record({
      eventType: 'input.injection.detected',
      severity: 'HIGH',
      sourceIp: '203.0.113.99',
      route: '/api/v1/items?q=' + encodeURIComponent(xssSample),
      outcome: 'detected',
      details: { category: inj.category, sample: xssSample },
    });
    console.log('  -> ALERT TERPICU:', JSON.stringify(res.triggeredAlerts[0]));
  }

  // Skenario 4 (Bonus): Tampering Tanda Tangan Digital (RULE-05)
  console.log('\n[Skenario 4] Simulasi Tampering Tanda Tangan Digital Ed25519 (RULE-05)...');
  const tamperRes = monitor.record({
    eventType: 'crypto.signature.tamper_detected',
    severity: 'CRITICAL',
    sourceIp: '192.0.2.55',
    userId: 'apoteker@aegismed.test',
    route: '/api/v1/diagnoses/11111111-1111-4111-8111-111111111111/verify',
    outcome: 'detected',
    details: { reason: 'signature_mismatch' },
  });
  console.log('  -> ALERT TERPICU:', JSON.stringify(tamperRes.triggeredAlerts[0]));

  // Uji False Positive Suppression setelah Tuning
  console.log('\n[Uji Tuning FP] Catatan klinis sah ("pH < 7.35, WBC > 12000, patient selected")...');
  const benign = detectInjectionPayload('pH < 7.35, WBC > 12000, patient selected for observation');
  console.log(`  -> Terdeteksi sebagai injeksi? ${benign.matched} (Diharapkan: false)`);

  console.log(`\nTotal Event Tercatat: ${monitor.getEvents().length}`);
  console.log(`Total Alert Terpicu : ${monitor.getAlerts().length}`);
  console.log('=== DEMO SELESAI ===');
}

main();
