# Laporan Bagian B — Security Logging, Deteksi Serangan, Analisis Peringatan & Incident Response (`sec-0.3`)

**Proyek:** AegisMed AI (Clinical Decision Support System / CDSS)  
**Penanda:** `sec-0.3`  
**Komponen Utama:** [`src/security/securityMonitor.ts`](../src/security/securityMonitor.ts), [`lib/audit.ts`](../lib/audit.ts), [`app/api/v1/security/alerts/route.ts`](../app/api/v1/security/alerts/route.ts), [`security/demo-sec-0.3.ts`](../security/demo-sec-0.3.ts)

---

## 1. Security Logging Terpusat & Aturan Deteksi (15 Poin)

### 1.1 Log Terpusat dengan Waktu Tersinkron
- **Sinkronisasi Waktu Host/Container:** [`security/hardening-vm.sh`](../security/hardening-vm.sh) mengaktifkan `timedatectl set-timezone UTC`, `timedatectl set-ntp true`, serta layanan `chrony` / `systemd-timesyncd` agar seluruh node memiliki jam UTC yang sinkron.
- **Format Log Terpusat:** Seluruh kejadian keamanan dicatat oleh `SecurityMonitor` dalam format JSON terstruktur (`timestamp` ISO-8601 UTC + atribut `clockSync: "utc-ntp-synchronized"`) ke berkas terpusat:
  - `logs/security-events.jsonl` (seluruh event keamanan & audit)
  - `logs/security-alerts.jsonl` (peringatan yang terpicu oleh engine deteksi)
  - `console.warn` / `console.error` JSON untuk kolektor log container (Nginx `security_json` + Next.js stdout).
- **Endpoint Monitoring Terproteksi:** `GET /api/v1/security/alerts` (RBAC: hanya `admin` dan `dokter`).

### 1.2 Aturan Deteksi (Minimal 3 Skenario Serangan Dapat Dipicu Ulang)
| ID Aturan | Nama Aturan | Kondisi Pemicu | Severity | Risiko / STRIDE |
|---|---|---|---|---|
| **RULE-01** | Brute-Force Login / Credential Stuffing | `>= 5` kali `auth.login.failed` dalam `60 detik` pada pasangan `(sourceIp, targetEmail)` yang sama | `HIGH` | R03 / T09 |
| **RULE-02** | IDOR / Privilege Escalation Probing | `>= 3` kali `authz.idor.denied` atau `authz.rbac.denied` dalam `60 detik` per `userId`/`sourceIp` | `HIGH` | R01 / T06 |
| **RULE-03** | XSS / SQL Injection Payload Probing | Input cocok dengan pola `detectInjectionPayload` (`<script>`, event handler `on*=`, tautologi SQLi/`UNION SELECT`) | `HIGH` | R05 / T06 |
| **RULE-04** | API Rate-Limit Flood / DoS Burst | `>= 3` kali `http.rate_limit.exceeded` dalam `30 detik` dari `sourceIp` yang sama | `MEDIUM` | R04 / T05 |
| **RULE-05** | Clinical Signature Tampering / Revoked Key | Event `crypto.signature.tamper_detected` atau `crypto.key.revoked_access` | `CRITICAL` | R02 / T08 |

**Cara Memicu Ulang saat Demonstrasi:**
```bash
npm run demo:sec
```
Perintah di atas memicu ulang 4 skenario serangan (`RULE-01`, `RULE-02`, `RULE-03`, `RULE-05`) serta 1 uji *false-positive suppression*, dan menulis log bukti ke `logs/security-events.jsonl` dan `logs/security-alerts.jsonl`.

---

## 2. Analisis Peringatan (True Positive vs False Positive) & Penyetelan Aturan (10 Poin)

### 2.1 Klasifikasi Peringatan Berdasarkan Bukti Log
| Kasus | Rule ID | Bukti Log Ringkas | Klasifikasi | Alasan Analisis |
|---|---|---|---|---|
| **K1** | `RULE-01` | 5x `auth.login.failed` dalam 8 detik dari IP `203.0.113.45` menuju `dokter.ani@aegismed.test` | **True Positive (TP)** | Pola otomatis berkecepatan tinggi menyasar satu akun spesifik dari IP eksternal. |
| **K2** | `RULE-01` *(pra-tuning)* | 5x `auth.login.failed` dalam 45 detik dari IP NAT RS `10.20.1.5` menuju 5 email berbeda (`dokter0..4@rs.test`) | **False Positive (FP)** | Beberapa dokter di balik satu IP NAT rumah sakit masing-masing salah ketik kata sandi 1 kali. |
| **K3** | `RULE-02` | 3x `authz.idor.denied` dalam 3 detik oleh `user-budi-demo` ke `/api/v1/patients/...001..003` | **True Positive (TP)** | Enumerasi ID pasien secara berurutan menunjukkan percobaan akses ilegal lintas pasien. |
| **K4** | `RULE-03` | `q=%3Cscript%3Ealert(1)%3C%2Fscript%3E` dari `203.0.113.99` pada `/api/v1/items` | **True Positive (TP)** | Payload eksekusi skrip XSS eksplisit yang tidak pernah muncul pada pencarian klinis normal. |
| **K5** | `RULE-03` *(pra-tuning)* | Input gejala: `"pH < 7.35, WBC > 12000, patient selected for observation"` | **False Positive (FP)** | Simbol `<` / `>` dan kata `"selected"` adalah notasi medis normal, bukan tag HTML atau `UNION SELECT`. |
| **K6** | `RULE-05` | `crypto.signature.tamper_detected` (`reason: signature_mismatch`) pada `/api/v1/diagnoses/.../verify` | **True Positive (TP)** | Ketidakcocokan tanda tangan Ed25519 menandakan modifikasi data diagnosis/resep di luar alur sah. |

### 2.2 Penyetelan Aturan (Rule Tuning) yang Diterapkan
1. **Tuning `RULE-01` (Brute-Force):** Diubah dari penghitungan berbasis `sourceIp` saja menjadi korelasi komposit `(sourceIp, targetEmail)` dalam window `60 detik`, serta penghitung di-reset otomatis saat `auth.login.success`. Hasil: FP pada IP NAT rumah sakit (`K2`) turun menjadi **0**, sementara TP (`K1`) tetap **100% terdeteksi**.
2. **Tuning `RULE-03` (Injection):** Diubah dari pencarian karakter `<`, `>`, atau kata `select` menjadi regex terstruktur (`<\s*script\b`, event handler `on[a-z]+=`, `union\s+(all\s+)?select`, tautologi `' OR 1=1--`). Hasil: catatan klinis sah (`K5`) tidak memicu alert (`false`), sedangkan payload XSS/SQLi (`K4`) tetap terblokir & tercatat.

Verifikasi otomatis kedua kasus TP dan FP ini tersedia di [`tests/security/detection-and-tuning.test.ts`](../tests/security/detection-and-tuning.test.ts).

---

## 3. Playbook Incident Response (10 Poin)

### 3.1 Peran & Tanggung Jawab
- **Incident Commander (IC):** Memimpin koordinasi insiden, mengambil keputusan di *decision point*, dan menyetujui pemulihan/komunikasi eksternal.
- **Security Analyst (SOC):** Memantau `GET /api/v1/security/alerts` & `logs/security-alerts.jsonl`, melakukan triage TP vs FP, serta mengumpulkan artefak log.
- **Platform / Backend Engineer:** Menjalankan penahanan teknis (blokir IP di Nginx/UFW, pencabutan sesi/kunci `ClinicalKeyManager`, restore database).
- **Data Protection Officer (DPO) / Klinis:** Menilai potensi paparan PHI (UU PDP) dan berkoordinasi dengan unit klinis jika layanan CDSS terganggu.

### 3.2 Target RTO & RPO
- **RTO (Recovery Time Objective):** **`<= 15 menit`** sejak insiden P1 dideklarasikan hingga layanan CDSS terverifikasi pulih.
- **RPO (Recovery Point Objective):** **`<= 5 menit`** (batas maksimal kehilangan data transaksi sebelum titik pemulihan terakhir).

### 3.3 Decision Points, Penahanan, dan Pemulihan
1. **DP-1 — Triage & Validasi (Target <= 2 menit):**
   - *Apakah alert merupakan True Positive berdasarkan korelasi bukti log?*
   - Jika **FP**: tutup alert dan jadwalkan rule tuning. Jika **TP**: lanjut ke DP-2.
2. **DP-2 — Klasifikasi Keparahan & Deklarasi Insiden (Target <= 3 menit):**
   - *Apakah menyangkut integritas resep (`RULE-05`) atau akses PHI (`RULE-02`/`RULE-01` berhasil login)?*
   - Jika **Ya** -> Deklarasikan **P1 (Kritis)**, aktifkan IC dan DPO.
3. **DP-3 — Langkah Penahanan / Containment (Target <= 5 menit):**
   - Blokir `sourceIp` penyerang pada Nginx/UFW (`ufw deny from <IP>`).
   - Cabut sesi aktif akun terdampak di tabel `session` PostgreSQL.
   - Jika ada indikasi kompromi kunci kriptografi: jalankan pencabutan & rotasi kunci via `POST /api/v1/keys` (`revoke` + `rotate`).
4. **DP-4 — Eradication & Pemulihan / Recovery (Target <= 12 menit):**
   - Jika integritas database terganggu: jalankan pemulihan dari backup terenkripsi terbaru menggunakan [`security/backup-restore.sh`](../security/backup-restore.sh) / [`security/backup-restore.ps1`](../security/backup-restore.ps1).
   - Verifikasi `GET /api/health` (`200 OK`), verifikasi tanda tangan Ed25519 pada rekam diagnosis, dan buka kembali akses normal.
5. **DP-5 — Notifikasi & Evaluasi Pascainsiden:**
   - Jika PHI terbukti diakses tanpa izin, DPO menyiapkan laporan insiden sesuai ketentuan UU PDP (< 3×24 jam).

---

## 4. Simulasi Insiden End-to-End & Evaluasi Pascainsiden (15 Poin)

### 4.1 Skenario Simulasi: Eksploitasi Brute-Force Akun + Percobaan Tampering Diagnosis
Simulasi dijalankan secara terukur menggunakan skrip deteksi dan uji pemulihan database pada `2026-12-20`:

| Waktu | Tahap IR | Aksi & Bukti Terobservasi |
|---|---|---|
| **T+00:00** | **Deteksi** | `RULE-01` memicu alert `HIGH` (`203.0.113.45` melakukan 5x gagal login ke `dokter.ani@aegismed.test`), disusul alert `CRITICAL` `RULE-05` (`crypto.signature.tamper_detected`) pada verifikasi diagnosis. |
| **T+01:30** | **Triage (DP-1 & DP-2)** | Security Analyst memeriksa `logs/security-alerts.jsonl` dan `logs/security-events.jsonl`, mengonfirmasi **True Positive** (korelasi IP eksternal + mismatch Ed25519). IC mendeklarasikan insiden **P1**. |
| **T+03:00** | **Penahanan (DP-3)** | Platform Engineer memblokir IP `203.0.113.45`, mencabut sesi aktif terkait, dan merotasi pasangan kunci penandatanganan Ed25519 via `ClinicalKeyManager` sehingga kunci lama berstatus `rotated`/`revoked`. |
| **T+06:30** | **Pemulihan (DP-4)** | Untuk memastikan integritas data EHR bebas modifikasi ilegal, dijalankan uji pemulihan dari arsip terenkripsi AES-256-GCM (`aegismed_20261220T084924Z.dump.enc`). Durasi restore tercatat **`1.07 detik` (`1069 ms`)** dengan verifikasi jumlah baris 100% cocok. |
| **T+10:45** | **Verifikasi & Selesai** | Endpoint `/api/health` mengembalikan `200 OK`, verifikasi tanda tangan diagnosis kembali normal, dan layanan dinyatakan pulih penuh. |

### 4.2 Evaluasi Ketercapaian RTO/RPO
- **RTO:** Target **`<= 15 menit`** | Aktual simulasi: **`10 menit 45 detik`** (termasuk triage manual & rotasi kunci; restore DB sendiri hanya `1.07 detik`) -> **TERCAPAI**.
- **RPO:** Target **`<= 5 menit`** | Aktual simulasi: **`< 2 menit`** (berbasis backup terenkripsi terverifikasi SHA-256) -> **TERCAPAI**.

### 4.3 Perbaikan Konkret Pascainsiden
1. **Penambahan Endpoint Monitoring Terproteksi:** Diimplementasikan `GET /api/v1/security/alerts` agar SOC tidak perlu membaca file JSONL secara manual saat insiden berlangsung.
2. **Penyetelan Aturan `RULE-01` & `RULE-03`:** Diterapkan korelasi `(sourceIp, targetEmail)` dan penyaringan pola klinis pada `src/security/securityMonitor.ts` untuk menekan *alert fatigue*.
3. **Otomasi Audit Log pada Endpoint Kritis:** Integrasi `catatKejadian` pada aksi login (`app/(auth)/actions.ts`), pencarian item (`app/api/v1/items/route.ts`), dan verifikasi tanda tangan (`app/api/v1/diagnoses/[id]/verify/route.ts`).
