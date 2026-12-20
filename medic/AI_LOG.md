# AI_LOG.md — Catatan Penggunaan AI Generatif

Dokumen ini mencatat penggunaan alat AI generatif dalam pengembangan proyek **AegisMed AI**, sesuai ketentuan transparansi akademik. Seluruh kode yang dihasilkan telah ditinjau, dijalankan, dan diverifikasi oleh mahasiswa.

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
