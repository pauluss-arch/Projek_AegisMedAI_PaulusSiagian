# AI_LOG.md — Catatan Penggunaan AI Generatif

Dokumen ini mencatat penggunaan alat AI generatif dalam pengembangan proyek **AegisMed AI**, sesuai ketentuan transparansi akademik. Seluruh kode yang dihasilkan telah ditinjau, dijalankan, dan diverifikasi oleh mahasiswa.

---

## Pembaruan: Milestone `sec-0.3` — Kontrol Jaringan & Data (Bagian A) + Security Logging & Incident Response (Bagian B)
- **Tanggal:** 20 Desember 2026
- **Alat AI:** Antigravity (Gemini)
- **Tujuan:**
  1. **Bagian A:** Memperkeras segmentasi jaringan Docker (`aegismed-edge` & `aegismed-internal`), menambahkan Reverse Proxy Nginx dengan TLS 1.2/1.3 only (tanpa protokol usang), membuat skrip backup terenkripsi AES-256-GCM + uji pemulihan dengan waktu tercatat, serta menyusun analisis risiko sebelum–sesudah (R01–R05) di `docs/bagian-a-jaringan-data.md`.
  2. **Bagian B:** Membangun engine log terpusat JSONL (`src/security/securityMonitor.ts`, `lib/audit.ts`, `GET /api/v1/security/alerts`) dengan timestamp UTC tersinkron, 5 aturan deteksi (`RULE-01` s.d. `RULE-05`), penyetelan aturan untuk menekan *false positive*, skrip demo repeatable (`npm run demo:sec`), serta Playbook & Simulasi Incident Response di `docs/bagian-b-incident-response.md`.
- **Bagian yang Dipakai atau Diubah:**
  - `docker-compose.yml`, `security/nginx/nginx.conf`, `security/hardening-vm.sh`, `app/api/health/route.ts`
  - `security/backup-restore.ps1`, `security/backup-restore.sh`
  - `src/security/securityMonitor.ts`, `lib/audit.ts`, `app/api/v1/security/alerts/route.ts`
  - `app/(auth)/actions.ts`, `app/api/v1/items/route.ts`, `app/api/v1/diagnoses/[id]/verify/route.ts`
  - `security/demo-sec-0.3.ts`, `tests/security/detection-and-tuning.test.ts`
  - `docs/bagian-a-jaringan-data.md`, `docs/bagian-b-incident-response.md`, `package.json`, `.gitignore`
- **Cara Memeriksanya:**
  - `npx vitest run` (11 file uji, 61 skenario lulus) & `npm run test:unit` (25 uji lulus).
  - `npx tsc --noEmit` dan `npx next build --webpack`.
  - `powershell -ExecutionPolicy Bypass -File .\security\backup-restore.ps1` (uji pemulihan DB nyata dengan waktu tercatat).
  - `npm run demo:sec` (memicu ulang skenario deteksi serangan & memeriksa `logs/security-events.jsonl` dan `logs/security-alerts.jsonl`).

---

## Pembaruan: Tugas 3 — Integrasi Kunci Publik (Bagian A) & Pengelolaan Kunci + Brankas Ekspor Klinis (Bagian B)
- **Tanggal:** 20 Desember 2026
- **Alat AI:** Antigravity (Gemini)
- **Tujuan:**
  1. Mengganti penanda integritas simetris (`demo-hmac-sha256`) pada alur utama penandatanganan diagnosis menjadi **Tanda Tangan Digital Ed25519** beserta endpoint verifikasi dan tampilan status di halaman detail asesmen.
  2. Merancang dan mengimplementasikan **Pengelolaan Siklus Hidup Kunci** (pembangkitan, penyimpanan terbungkus AES-256-GCM, rotasi, dan pencabutan) serta fitur **Brankas Ekspor Klinis Terenkripsi Hibrida (X25519 + HKDF-SHA256 + AES-256-GCM)**.
  3. Menyusun dokumen `KEPUTUSAN.md`, `docs/tugas3-kriptografi.md`, serta skenario uji otomatis positif & negatif untuk Bagian A dan Bagian B.
- **Ringkasan Perintah / Prompt:**
  Meminta perancangan dan implementasi integrasi mekanisme kunci publik pada alur utama produk (Bagian A), pengembangan satu fitur kriptografi beserta pengelolaan kuncinya dan perbandingan alternatif di `KEPUTUSAN.md` (Bagian B), minimal 5 skenario uji Bagian A dan minimal 2 skenario uji Bagian B termasuk uji negatif, tanpa menyimpan secret atau data pribadi nyata di repositori.
- **Bagian yang Dipakai atau Diubah:**
  - `src/crypto/keyManager.ts` (baru)
  - `src/crypto/diagnosisSignature.ts` (baru)
  - `src/crypto/clinicalVault.ts` (baru)
  - `app/actions/patientActions.ts` (diubah: `signDiagnosisAction` menggunakan Ed25519)
  - `app/assessments/[id]/page.tsx` (diubah: verifikasi tanda tangan Ed25519)
  - `app/api/v1/diagnoses/[id]/verify/route.ts` (baru)
  - `app/api/v1/keys/route.ts` (baru)
  - `tests/crypto/diagnosis-signature.test.ts` (baru, 8 skenario uji)
  - `tests/crypto/key-lifecycle-vault.test.ts` (baru, 6 skenario uji)
  - `KEPUTUSAN.md`, `docs/tugas3-kriptografi.md`, `.env.example`, `AI_LOG.md`
- **Cara Memeriksanya:**
  - Menjalankan `npx vitest run tests/crypto/` (memastikan 8 uji Bagian A dan 6 uji Bagian B lulus).
  - Menjalankan `npm run test:unit` dan `npx vitest run` (memastikan seluruh uji regresi proyek lulus).
  - Menjalankan `npx tsc --noEmit` dan `npm run build` untuk memverifikasi kompilasi TypeScript dan build Next.js.
  - Memeriksa bahwa tidak ada private key, token, atau data pasien nyata di repositori (seluruh data uji bersifat sintetis).

---

## Catatan Penggunaan AI Sebelumnya
Riwayat penggunaan AI pada tahap awal (perancangan UI, Threat Modeling `sec-0.1`, dan modul dasar `aeadCrypto.ts`) tetap tersimpan di [`docs/AI_LOG.md`](docs/AI_LOG.md).
