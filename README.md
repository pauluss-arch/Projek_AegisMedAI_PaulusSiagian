# AegisMed AI — Clinical Decision Support System (CDSS)
> **Tugas Terintegrasi:** Pengembangan Aplikasi Web, Keamanan Komputasi dan Siber, serta Kriptografi  
> **Milestone:** v0.1 / sec-0.1

---

## 📌 1. Konsep & Deskripsi Produk

### A. Nama & Visi Produk
* **Nama Produk:** AegisMed AI
* **Kategori:** Clinical Decision Support System (CDSS) Berbasis Web
* **Visi Produk:** Menjadi asisten AI medis (*co-pilot*) di rumah sakit yang membantu dokter mendiagnosis penyakit secara presisi, mendeteksi indikasi penyakit langka, serta memberikan rekomendasi peresepan antibiotik yang tepat guna mencegah kesalahan diagnosis (*diagnostic error*) dan resistensi antimikroba (AMR).

### B. Permasalahan yang Diselesaikan
1. **Diagnostic Error (Kesalahan Diagnosis):** Tingginya risiko kesalahan diagnosis pada kasus klinis kompleks atau penyakit langka yang jarang ditemui dokter dalam praktik sehari-hari.
2. **Resistensi Antimikroba (AMR):** Peresepan antibiotik yang kurang tepat, dosis berlebih, atau ketidaksesuaian dengan fungsi organ (ginjal/hati) dan alergi pasien.
3. **Komunikasi Medis Pasien:** Kurangnya pemahaman pasien terhadap kondisi penyakitnya akibat jargon medis yang rumit.
4. **Pencocokan Gejala Bahasa Awam & Typo:** Kegagalan pencarian saat gejala dimasukkan menggunakan bahasa biasa/awam (misal: `"pusing"`, `"sakit perut"`, `"menceret"`, `"extrem headache"`) atau terdapat typo.

### C. Sasaran Pengguna
* **Dokter Umum & Dokter Spesialis:** Membantu verifikasi *differential diagnosis*, penyesuaian dosis obat, dan deteksi penyakit langka secara *real-time*[cite: 3].
* **Tenaga Farmasi / Apoteker Rumah Sakit:** Memverifikasi keamanan antibiotik, riwayat alergi, dan penyesuaian dosis organ[cite: 3].
* **Pasien Rumah Sakit:** Membaca penjelasan penyakit dan petunjuk perawatan rumah dalam bahasa yang ramah awam[cite: 3].

### D. Kontribusi Integrasi Lintas Mata Kuliah
* **Pengembangan Aplikasi Web:** Pembangunan antarmuka interaktif, komponen reusable, validasi form *client-side*, integrasi database, pencocokan sinonim/bahasa awam (*Fuzzy Natural Language Engine*), dan estetika UI bertema *Dark Navy / Cyberpunk*[cite: 1, 2, 3].
* **Keamanan Komputasi dan Siber:** Threat Modeling (STRIDE, DFD, Risk Assessment), sistem *Role-Based Access Control* (RBAC), mitigasi OWASP Top 10, dan jejak audit rekam medis[cite: 3].
* **Kriptografi:** Anonimisasi data pribadi pasien (*SHA-256 Pseudonymization*) sebelum dikirim ke AI, enkripsi rekam medis (*AES-256-GCM*), dan verifikasi integritas data[cite: 3].

---

## 🔐 2. Kebutuhan & Modul Kriptografi

### A. Tabel Kebutuhan Kriptografi
| Nama Data Sensus / Produk | Tujuan Keamanan | Algoritma / Mekanisme | Prioritas |
|---|---|---|---|
| **Identitas Pasien (Nama & NIK)** | *Confidentiality & Anonymization* | SHA-256 Pseudonymization Hashing | **High** |
| **Catatan Rekam Medis & Diagnosa AI** | *Confidentiality & Integrity* | AES-256-GCM (Authenticated Encryption) | **High** |
| **Resep Digital Antibiotik Dokter** | *Authenticity & Non-Repudiation* | HMAC-SHA256 Digital Verification | **Medium** |

### B. Rancangan Komponen Kriptografi
1. **Anonimisasi Identitas Pasien (SHA-256):**
   - **Masukan:** String Nama Asli Pasien (misal: `"Siti Rahma"`).
   - **Proses:** Hashing menggunakan SHA-256 dengan format output Heksadesimal.
   - **Keluaran:** Hash anonim sepanjang 64 karakter heksadesimal (`"PAT-8A9F-2026"`).
   - **Representasi Data:** Hex String.
2. **Enkripsi Rekam Medis (AES-256-GCM):**
   - **Masukan:** Teks Rekam Medis/Diagnosa (`Plaintext`) dan Kunci Rahasia 256-bit (`Hex`).
   - **Proses:** Enkripsi simetris AES-256-GCM dengan *Initialization Vector* (IV) 96-bit unik.
   - **Keluaran:** Objek `{ ciphertext, iv, authTag }`.
   - **Sumber Keacakan (CSPRNG):** `crypto.getRandomValues()` / `crypto.randomBytes(12)` untuk menghasilkan IV yang selalu unik dan aman secara kriptografis.

---

## 🚀 3. Fitur Utama

1. **Fuzzy Natural Language & Layman Symptom Matching:**
   - Mampu mengekstrak kata kunci medis dari masukan kalimat biasa, bahasa awam, maupun typo pasien (misal: *"extrem headache"*, *"menceret"*, *"pusing banget"*) serta mengabaikan *stop-words*.
2. **AI Diagnosis & Interactive Diagnostic Cards:**
   - Kartu hasil *differential diagnosis* bertema *Dark Mode* yang dapat diklik (*clickable*) untuk membuka modal detail.
   - Penjelasan penyakit ramah pasien (non-teknis) beserta tanda bahaya (*red flags*).
3. **Smart Antibiotic Stewardship Verification:**
   - Pencocokan antibiotik teruji klinis berdasarkan patogen dan indikasi.
   - Penyesuaian dosis otomatis berdasarkan slider fungsi ginjal pasien (eGFR) dan centang alergi penisilin/sulfa.
4. **Rare Disease Knowledge Explorer (Tab 3):**
   - Katalog dan pencarian real-time 12+ penyakit langka berbasis kode ICD-11 dan pola gejala klinis (*symptom signals*).
5. **PDF Export / Print-Ready Medical Report Generator:**
   - Menyediakan fungsi cetak/ekspor resume medis lengkap dengan identitas terenkripsi dan status tanda tangan digital.
6. **Audit History Log & PostgreSQL Persistence (Tab 4):**
   - Merekam pasien dan hasil evaluasi di PostgreSQL; data dapat dibaca kembali setelah *refresh* dan dihapus bersama diagnosis terkait.
7. **Visual Match Score Analytics Bar:**
   - Bilah grafik progresi visual untuk persentase probabilitas hasil diagnosis.
8. **Quick Clinical Presets:**
   - Tombol satu-klik untuk memuat skenario klinis langsung (misal: *"Load CAP Pneumonia"*, *"Load UTI"*, *"Load Rare Fabry Crisis"*).

---

## 🛠️ 4. Teknologi yang Digunakan

* **Framework Utama:** Next.js 16 App Router dengan React 19
* **Bahasa Pemrograman:** TypeScript
* **Styling & UI:** Tailwind CSS (Dark Mode Aesthetic / Medical Cyberpunk)
* **Aksesibilitas (a11y):** HTML5 Semantik, atribut ARIA (`aria-invalid`), label eksplisit `htmlFor`, dan kontras warna WCAG 2.1 AA.
* **Kriptografi:** Web Crypto API / Node `crypto` (SHA-256, AES-256-GCM).
* **Autentikasi & Otorisasi:** Better Auth `better-auth@1.7.30` (diverifikasi dengan `npm ls better-auth`, Modul 10).

---

## 📁 5. Struktur Folder Proyek & Data

`src/mock/diseasesData.ts` menjadi data sumber seed untuk katalog referensi sintetis. Workspace membaca katalog dan catatan pasien dari PostgreSQL; data preferensi non-identitas (eGFR dan alergi untuk sesi lokal) tetap disimpan di browser:

```text
medic/
├── app/
│   ├── about/                   # Informasi produk
│   ├── assessments/[id]/        # Detail riwayat pemeriksaan PostgreSQL
│   ├── clinical-tools/          # Direktori fitur klinis AegisMed
│   ├── layout.tsx               # Root layout, metadata, dan navigasi
│   └── page.tsx                 # Workspace utama
├── src/
│   ├── components/              # Komponen UI bersama
│   ├── crypto/                  # Pseudonimisasi, enkripsi, dan pengujian
│   ├── features/                # Diagnosis, stewardship, referensi, dan riwayat
│   ├── mock/                    # Sumber seed katalog penyakit sintetis
│   ├── utils/                   # Pencocokan gejala dan preferensi lokal
│   └── App.tsx                  # Interaksi workspace utama
├── docs/                        # Dokumentasi dan bukti audit
├── security/                    # Threat model
├── package.json                 # Dependensi dan skrip proyek
└── next.config.ts               # Konfigurasi Next.js dan redirect URL lama
│   ├── page.tsx
│   ├── layout.tsx
│   └── assessments/
│       └── [id]/
│           └── page.tsx
├── src/
│   ├── App.tsx
│   ├── components/
│   │   ├── Layout/
│   │   │   └── Navbar.tsx
│   │   └── UI/
│   │       ├── Button.tsx
│   │       ├── Card.tsx
│   │       ├── Input.tsx
│   │       ├── Modal.tsx
│   │       ├── Badge.tsx
│   │       ├── Icons.tsx
│   │       └── Textarea.tsx
│   ├── features/
│   │   ├── diagnosis/
│   │   ├── antibiotic-checker/
│   │   ├── audit-history/
│   │   └── rare-disease-explorer/
│   ├── crypto/
│   ├── mock/
│   │   └── diseasesData.ts
│   ├── types/
│   │   └── index.ts
│   ├── utils/
│   │   ├── symptomMatcher.ts
│   │   └── assessmentStorage.ts
│   └── index.css
├── docs/
│   └── dokumentasi dan screenshot pengujian
├── security/
│   └── THREAT_MODEL.md
├── package.json
├── package-lock.json
├── tsconfig.json
├── next.config.ts
├── postcss.config.js
├── tailwind.config.js
└── .gitignore
```

# 💻 6. Petunjuk Menjalankan Proyek & Pengujian

## A. Menjalankan Aplikasi Web

1. **Masuk ke folder proyek:**

   ```bash
   cd medic
   ```

2. **Install dependensi:**

   ```bash
   npm install
   ```

3. **Jalankan development server:**

   ```bash
   npm run dev
   ```

4. **Akses di Browser:** Buka `http://localhost:3000`.

## B. Menjalankan Uji Otomatis Kriptografi (Unit Test)

Jalankan perintah berikut untuk mengeksekusi skenario uji otomatis:

```bash
npm test
```

---

# 🧪 7. Laporan Pengujian Aksesibilitas (Lighthouse A11y Audit)

- **Halaman yang Diuji:** `http://localhost:5173/` (Dashboard Utama AegisMed AI)
- **Mode Pengujian:** Navigation (Default)
- **Perangkat Diemulasikan:** Desktop & Mobile (375px, 768px, 1440px)
- **Versi Browser:** Google Chrome v124+
- **Skor Lighthouse Accessibility:** **94 / 100** (Memenuhi kriteria min. 85)

## 🔐 Modul Kriptografi produk (Tugas Kriptografi)

### 📋 1. Tabel Kebutuhan Kriptografi
| Nama Data Sensus / Produk | Tujuan Keamanan | Algoritma / Mekanisme | Prioritas |
|---|---|---|---|
| **Identitas Pasien (Nama & NIK)** | *Confidentiality & Anonymization* | SHA-256 Pseudonymization Hashing | **High** |
| **Catatan Rekam Medis & Diagnosa AI** | *Confidentiality & Integrity* | AES-256-GCM (Authenticated Encryption) | **High** |
| **Resep Digital Antibiotik Dokter** | *Authenticity & Non-Repudiation* | HMAC-SHA256 Digital Verification | **Medium** |

---

### 📐 2. Rancangan Komponen Kriptografi
1. **Anonimisasi Identitas Pasien (SHA-256):**
   - **Masukan:** String Nama Asli Pasien (misal: `"paulus siagian"`).
   - **Proses:** Hashing menggunakan SHA-256 dengan format output Heksa desimal.
   - **Keluaran:** Hash anonim sepanjang 64 karakter heksadesimal (`"PAT-SHA256-..."`).
   - **Representasi Data:** Hex String.

2. **Enkripsi Rekam Medis (AES-256-GCM):**
   - **Masukan:** Teks Rekam Medis/Diagnosa (`Plaintext`) dan Kunci Rahasia 256-bit (`Hex`).
   - **Proses:** Enkripsi simetris AES-256-GCM dengan *Initialization Vector* (IV) 96-bit unik.
   - **Keluaran:** Objek `{ ciphertext, iv, authTag }`.
   - **Sumber Keacakan (CSPRNG):** `crypto.randomBytes(12)` untuk menghasilkan IV yang selalu unik dan aman secara kriptografis.

---

### 🧪 3. Skenario Uji Otomatis (Unit Testing)

Terdapat **4 skenario uji otomatis** di berkas `src/crypto/patientCrypto.test.ts`:

1. **Uji Positif 1 (Consistency Test):** Memastikan fungsi *hash* SHA-256 menghasilkan nilai terenkripsi yang konsisten untuk input nama pasien yang sama. (**BERHASIL**)
2. **Uji Positif 2 (Reversibility Test):** Memastikan proses Enkripsi AES-256-GCM dan Dekripsi dengan kunci yang benar mengembalikan rekam medis asli tanpa ada data terdistorsi. (**BERHASIL**)
3. **Uji Positif 3 (CSPRNG Randomness Test):** Memastikan dua proses enkripsi berurutan dengan teks yang sama menghasilkan *Initialization Vector* (IV) dan *ciphertext* yang berbeda (mencegah *replay attack*). (**BERHASIL**)
4. **Uji Negatif / Edge Case (Security Failure Test):** Memastikan proses dekripsi dengan kunci rahasia (*Secret Key*) yang salah **Gagal (Throws Error)** dan menolak mengekspos data rekam medis pasien. (**BERHASIL**)

#### Cara Menjalankan Uji Otomatis:
Jalankan perintah berikut di terminal Anda:
```bash
npm run test:crypto
# atau menggunakan node/ts-node langsung:
npx tsx src/crypto/patientCrypto.test.ts
```

---

## Milestone 2 (v0.2) — PostgreSQL persistence

The Next.js App Router stores patient assessment records in PostgreSQL with Prisma 7. From `medic`, copy `.env.example` to `.env`, set `DATABASE_URL` to your PostgreSQL connection string, and configure `SESSION_SECRET` to a random secret of at least 32 bytes. Keep `.env` private.

Run these commands from the `medic` directory:

```bash
npx prisma migrate dev --name init_v0.2
npx prisma generate
npx prisma db seed
```

The seed is idempotent and inserts synthetic disease-reference entries and one synthetic patient. Patient names entered through the assessment form are stored as keyed HMAC-SHA-256 pseudonyms; raw names are not persisted. SHA-256/HMAC pseudonymization is not encryption. Use synthetic data only: this demonstration is not certified for clinical use or regulatory compliance.

For an existing database where `catalog_items` already exists but its baseline migration is not recorded, back up the database and mark that baseline applied before migrating:

```bash
npx prisma migrate resolve --applied 20261107164000_baseline_catalog
```


---

## Milestone 3 (v0.3) — RESTful API, Integrasi Layanan, Autentikasi & Keamanan

### Perkembangan Fitur & Arsitektur
- **RESTful API & Standar RFC 9457:** Seluruh endpoint di `app/api/v1/` (`patients`, `patients/[id]`, `patients/[id]/diagnoses`, `obat`, `items`, `items/[id]`, `pengguna`) menggunakan format kesalahan standar `application/problem+json` melalui `src/lib/http/problem-details.ts`, dengan dokumentasi lengkap di [`medic/docs/api/openapi.yaml`](medic/docs/api/openapi.yaml).
- **Integrasi Layanan Eksternal:** Endpoint `GET /api/v1/obat`, komponen `components/KartuKeamananObat.tsx`, dan fitur `src/features/AntibioticChecker.tsx` mengintegrasikan **OpenFDA Drug Label API** (`lib/eksternal/obat.ts`) lengkap dengan *loading state* (`Suspense` / tombol status), penanganan kegagalan (`503 Service Unavailable`), dan pesan status yang informatif.
- **Autentikasi & Sesi (`better-auth@1.7.30`):** Autentikasi email/kata sandi (`scrypt`) dan sesi PostgreSQL (`httpOnly` cookie `better-auth.session_token`) dikonfigurasi di `medic/lib/auth.ts` dan diekspos lewat `medic/app/api/auth/[...all]/route.ts`, serta halaman `/masuk`, `/daftar`, dan `/dasbor`.
- **Otorisasi Berlapis & Anti-IDOR:**
  - `medic/lib/otorisasi.ts`: matriks akses *deny-by-default* untuk peran `PENGGUNA` dan `ADMIN`, serta `cakupanItem(p)` berbasis `pemilikId`.
  - `medic/lib/dal.ts`: verifikasi sesi server melalui `ambilSesi()` dan `sesiWajib()`.
  - `medic/proxy.ts`: pengalihan optimistik cookie pada `/dasbor/:path*` dan `/admin/:path*`.
  - `medic/lib/audit.ts`: pencatatan kejadian `akses_ditolak` saat percobaan akses tidak sah.
- **Evaluasi Keamanan OWASP Top 10:2025:** Analisis ancaman, kontrol mitigasi, bukti pengujian, keterbatasan, dan risiko residual didokumentasikan di [`medic/docs/keamanan.md`](medic/docs/keamanan.md) serta [`medic/docs/Praktikum/modul-10.md`](medic/docs/Praktikum/modul-10.md).

### Konfigurasi Environment Tambahan (v0.3)
Salin [`medic/.env.example`](medic/.env.example) ke `medic/.env` dan isi variabel berikut (jangan pernah commit `.env`):
- `DATABASE_URL`: string koneksi PostgreSQL lokal/uji.
- `BETTER_AUTH_SECRET`: secret acak minimal 32 byte (`openssl rand -base64 32`).
- `BETTER_AUTH_URL`: URL aplikasi lokal (`http://localhost:3000`).
- `OPENFDA_API_URL`: endpoint OpenFDA Drug Label API (`https://api.fda.gov/drug/label.json`).
- `OPENFDA_API_KEY`: opsional (kosongkan untuk kuota publik tanpa key).

### Menjalankan & Menguji (v0.3)
Dari direktori `medic`:
```bash
npm run db:start
npx prisma migrate deploy
npx prisma generate
npm run dev
```
Untuk menjalankan seluruh rangkaian pengujian otomatis (Vitest & TypeScript):
```bash
npx tsc --noEmit
npx dotenv -e .env.test -- prisma migrate deploy
npx vitest run
```
Untuk mempromosikan akun uji menjadi `ADMIN`:
```bash
npx tsx prisma/jadikan-admin.ts <email>
```
