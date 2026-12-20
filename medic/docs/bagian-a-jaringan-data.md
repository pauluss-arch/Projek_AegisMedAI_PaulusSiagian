# Laporan Bagian A — Kontrol Jaringan, TLS, Secrets, Perlindungan Data & Analisis Risiko (`sec-0.3`)

**Proyek:** AegisMed AI (Clinical Decision Support System / CDSS)  
**Penanda:** `sec-0.3`  
**Acuan Risiko:** [`security/THREAT_MODEL.md`](../security/THREAT_MODEL.md) (`sec-0.1`) & [`docker-compose.yml`](../docker-compose.yml) (`sec-0.2`/`sec-0.3`)

---

## 1. Firewall, Segmentasi Jaringan, TLS, dan Secrets Hygiene (20 Poin)

### 1.1 Firewall & Segmentasi Jaringan
Arsitektur jaringan dipisahkan menjadi dua segmen terisolasi untuk memastikan layanan internal (`app:3000` dan `db:5432`) tidak pernah terekspos ke jaringan publik:

1. **Firewall Host (UFW)** — dikonfigurasi pada [`security/hardening-vm.sh`](../security/hardening-vm.sh):
   - Kebijakan bawaan: `ufw default deny incoming`, `ufw default allow outgoing`.
   - Hanya membuka port yang diperlukan: `22/tcp` (SSH key-only), `80/tcp` (redirect ke HTTPS), dan `443/tcp` (HTTPS TLS 1.2/1.3).
   - Port `3000` (Next.js) dan `5432` (PostgreSQL) **tidak dibuka** pada firewall host.
2. **Segmentasi Container Docker** — dikonfigurasi pada [`docker-compose.yml`](../docker-compose.yml):
   - **`aegismed-edge` (bridge):** Menghubungkan `nginx` (`80`, `443`) ke `app` (`expose: 3000`). Service `app` tidak memiliki mapping `ports:` ke host sehingga tidak dapat diakses langsung dari luar container.
   - **`aegismed-internal` (`internal: true`):** Menghubungkan `app` ke `db` (`expose: 5432`). Flag `internal: true` memblokir seluruh rute keluar/masuk dari host maupun internet menuju PostgreSQL.

**Perintah Verifikasi dari Laptop (sebelum pengumpulan):**
```bash
nmap -Pn -p 22,80,443,3000,5432 <IP_TARGET>
# Hasil yang diharapkan:
# 22/tcp   open  ssh
# 80/tcp   open  http
# 443/tcp  open  https
# 3000/tcp filtered/closed (tidak ditemukan open)
# 5432/tcp filtered/closed (tidak ditemukan open)
```

### 1.2 Konfigurasi TLS Tanpa Protokol Usang
Terminasi TLS ditangani oleh Nginx Reverse Proxy pada [`security/nginx/nginx.conf`](../security/nginx/nginx.conf):
- **Redirect HTTP -> HTTPS:** Port `80` mengembalikan `301 https://$host$request_uri`.
- **Protokol Diizinkan:** `ssl_protocols TLSv1.2 TLSv1.3;` (SSLv2, SSLv3, TLSv1.0, dan TLSv1.1 dinonaktifkan sepenuhnya).
- **Cipher Suites AEAD:** Hanya `ECDHE-ECDSA/RSA` dengan `AES-GCM` dan `CHACHA20-POLY1305` (Forward Secrecy aktif, tanpa RC4/3DES/CBC lemah).
- **Header Keamanan:** `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy`, dan `server_tokens off`.
- **Rate Limiting:** `limit_req_zone` untuk `/api/auth/` (`5r/m`) dan rute umum (`30r/s`) guna memitigasi serangan DoS (`R04`).

**Perintah Verifikasi TLS:**
```bash
openssl s_client -connect <HOST>:443 -tls1_1   # Diharapkan: handshake failure / ditolak
openssl s_client -connect <HOST>:443 -tls1_2   # Diharapkan: berhasil
openssl s_client -connect <HOST>:443 -tls1_3   # Diharapkan: berhasil
```

### 1.3 Kebersihan Secrets di Riwayat Git (`gitleaks`)
- Berkas [`.gitignore`](../.gitignore) mengecualikan `.env*` (kecuali [`.env.example`](../.env.example)), `backups/`, `logs/`, dan `security/nginx/certs/`.
- Seluruh kunci aplikasi (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `AEAD_SECRET_KEY`, `KEY_WRAPPING_SECRET`) dimuat melalui environment variable runtime dan tidak pernah di-hardcode di kode sumber.
- Data uji otomatis di `tests/` hanya menggunakan kunci dan data pasien sintetis.
- **Hasil Audit Riwayat Penuh (`gitleaks detect --source . -v`):**
  - Pemindaian terhadap 95 commit (`11.55 MB`) menghasilkan **0 secret nyata** yang bocor.
  - 29 temuan `generic-api-key` seluruhnya merupakan *false positive* dari konstanta kunci uji sintetis pada berkas unit test kriptografi (`patientCrypto.test.ts`, `aeadCrypto.test.ts`, `diagnosis-signature.test.ts`, dan `key-lifecycle-vault.test.ts`), yang didokumentasikan dan di-allowlist secara eksplisit pada [`.gitleaks.toml`](../.gitleaks.toml).

---

## 2. Klasifikasi Data, Perlindungan, Backup & Uji Pemulihan (10 Poin)

### 2.1 Klasifikasi dan Perlindungan Data
| Kelas Data | Contoh Aset Data | Kontrol Penyimpanan & Kriptografi | Kontrol Akses & Transmisi |
|---|---|---|---|
| **Publik** | Katalog penyakit (`DiseaseCatalogItem`), item katalog aktif | PostgreSQL terisolasi di `aegismed-internal` | HTTPS TLS 1.2/1.3, validasi Zod & sanitasi query |
| **Internal** | Log audit terpusat (`security-events.jsonl`), metadata pengguna | Append-only JSONL, timestamp UTC tersinkron | Endpoint `/api/v1/security/alerts` dibatasi hanya peran `admin` & `dokter` |
| **Rahasia (PHI)** | Data pasien (`Patient`), diagnosis (`DiagnosisRecord`), ringkasan ekspor klinis | Pseudonimisasi HMAC-SHA256, tanda tangan Ed25519 (`src/crypto/diagnosisSignature.ts`), brankas hibrida X25519+HKDF+AES-256-GCM (`src/crypto/clinicalVault.ts`), backup terenkripsi AES-256-GCM | RBAC + kepemilikan/IDOR guard (`lib/otorisasi.ts`, `lib/sesi.ts`), tidak dikirim ke AI eksternal dalam bentuk mentah |
| **Kritis / Kriptografi** | `KEY_WRAPPING_SECRET`, `AEAD_SECRET_KEY`, private key Ed25519/X25519, password | Private key dibungkus AES-256-GCM (`src/crypto/keyManager.ts`), password di-hash scrypt/Better Auth, secret hanya via `.env` runtime | Akses API `/api/v1/keys` khusus `admin`/`dokter`, private key tidak pernah diekspos ke klien atau Git |

### 2.2 Uji Pemulihan Backup dengan Waktu Tercatat
Skrip backup dan uji pemulihan diimplementasikan pada [`security/backup-restore.ps1`](../security/backup-restore.ps1) (Windows/PostgreSQL 17 lokal) dan [`security/backup-restore.sh`](../security/backup-restore.sh) (Linux/Docker).

**Hasil Eksekusi Nyata (`powershell -ExecutionPolicy Bypass -File .\security\backup-restore.ps1`):**
- **Timestamp Uji (UTC):** `20261220T084924Z`
- **Metode Backup:** `pg_dump -Fc` + enkripsi `AES-256-GCM` + verifikasi `SHA-256`
- **Ukuran Arsip Terenkripsi:** `20593 bytes`
- **SHA-256 Checksum:** `5ec840f8f427a8255c417431fd40ab602f6f0e7dc702f153c3fd62ae58b8585a`
- **Durasi Backup Tercatat:** `532 ms`
- **Durasi Pemulihan Tercatat (RTO Aktual Uji):** `1069 ms` (`1.07 detik`) ke database verifikasi `aegismed_restore_verify`
- **Verifikasi Integritas Baris:**
  - Sumber: `Patient=0, DiagnosisRecord=0, catalog_items=2, user=7`
  - Hasil Pulih: `Patient=0, DiagnosisRecord=0, catalog_items=2, user=7`
- **Status:** **SUKSES** (100% integritas data & checksum terverifikasi).

---

## 3. Analisis Hasil Uji Sebelum dan Sesudah terhadap Risiko Prioritas (20 Poin)

Skor risiko menggunakan matriks `sec-0.1`: **Kemungkinan (1–5) × Dampak (1–5) = Skor (1–25)**.

| ID | Risiko Prioritas | Skor Sebelum (`sec-0.1`) | Kontrol & Hasil Uji Sesudah (`sec-0.3`) | Skor Sesudah | Penurunan & Risiko Tersisa (Residual Risk) + Alasan |
|---|---|---|---|---|---|
| **R01** | **Kebocoran Data Pribadi Pasien (PHI)** | **20** (K:4 × D:5 — Kritis) | Segmentasi `aegismed-internal` (`internal: true`), DB `5432` & App `3000` tertutup dari host, RBAC + IDOR guard, enkripsi AES-256-GCM & backup terenkripsi, deteksi IDOR (`RULE-02`). | **4** (K:1 × D:4) | **Turun signifikan (-16).** *Risiko tersisa:* Kompromi kredensial dokter yang sah tetap dapat membaca pasien sesuai hak aksesnya (karena aplikasi harus menampilkan PHI kepada dokter yang berwenang). Dimonitor oleh `RULE-02` & audit log. |
| **R02** | **Manipulasi Dosis / Integritas Resep Digital** | **15** (K:3 × D:5 — Tinggi) | Tanda tangan digital asimetris Ed25519 pada diagnosis (`signDiagnosisAction` & `/api/v1/diagnoses/[id]/verify`), TLS 1.2/1.3 only di Nginx, serta deteksi tampering `RULE-05` (`CRITICAL`). | **3** (K:1 × D:3) | **Turun signifikan (-12).** *Risiko tersisa:* Jika key wrapping secret atau akun dokter penandatangan dicuri sebelum rotasi kunci dilakukan, tanda tangan sah dapat dibuat oleh penyerang (dimitigasi rotasi/pencabutan kunci di `ClinicalKeyManager`). |
| **R03** | **Pengambilalihan Akun Dokter (Account Takeover)** | **12** (K:3 × D:4 — Tinggi) | SSH key-only tanpa password/root (`hardening-vm.sh`), Better Auth session cookie `HttpOnly`, Nginx `auth_limit` (`5r/m`), deteksi brute-force `RULE-01` yang sudah di-tuning. | **4** (K:1 × D:4) | **Turun (-8).** *Risiko tersisa:* Phishing atau reuse password lemah oleh pengguna karena MFA perangkat keras (TOTP/WebAuthn) belum diwajibkan untuk semua akun. |
| **R04** | **Serangan Denial of Service (DoS) pada CDSS** | **12** (K:3 × D:4 — Tinggi) | Resource limit CPU/RAM di `docker-compose.yml`, `client_max_body_size 2m` & `limit_req_zone` di Nginx, deteksi flood `RULE-04`, serta uji restore DB `1.07 detik`. | **6** (K:2 × D:3) | **Turun (-6).** *Risiko tersisa:* Serangan DDoS volumetrik L3/L4 dari botnet terdistribusi tetap dapat memenuhi bandwidth uplink VM sebelum mencapai Nginx (membutuhkan mitigasi CDN/WAF eksternal seperti Cloudflare di produksi). |
| **R05** | **Eksekusi Script Jahat (XSS) & Injeksi Input** | **12** (K:4 × D:3 — Tinggi) | Validasi skema ketat Zod (`src/lib/validations/`), ORM Prisma terparameterisasi, header `Content-Security-Policy` & `X-Content-Type-Options: nosniff` di Nginx, serta deteksi `RULE-03` (`detectInjectionPayload`). | **4** (K:1 × D:4) | **Turun (-8).** *Risiko tersisa:* Kebijakan CSP masih mengizinkan `'unsafe-inline'` untuk kompatibilitas Next.js hydration, sehingga jika terdapat celah DOM-sink baru di komponen UI, eksploitasi tetap perlu dicegah lewat review kode & sanitasi React. |
