# Dokumentasi Keamanan, Otorisasi, dan Evaluasi Risiko — AegisMed AI (v0.3)

## 1. Konfigurasi Autentikasi & Pengelolaan Sesi

- **Penyedia Autentikasi:** Better Auth (`better-auth@1.7.30`) pada `lib/auth.ts` dengan adaptor PostgreSQL (`prismaAdapter(prisma, { provider: 'postgresql' })`) dan plugin `nextCookies()`.
- **Metode Masuk & Hashing Kata Sandi:** Autentikasi email dan kata sandi (`minPasswordLength: 8`, `maxPasswordLength: 128`) menggunakan algoritma derivasi kunci `scrypt` bawaan Better Auth.
- **Sesi & Cookie:** Token sesi disimpan di tabel PostgreSQL `session` (kedaluwarsa bawaan 7 hari) dan dikirim melalui cookie `better-auth.session_token` bertanda `httpOnly`.
- **Proteksi Atribut Peran (`role`):** Kolom `user.additionalFields.role` dikonfigurasi dengan `type: ['PENGGUNA', 'ADMIN']`, `defaultValue: 'PENGGUNA'`, dan `input: false` sehingga payload pendaftaran tidak dapat menyuntikkan peran `ADMIN`. Skema Zod `SkemaDaftar` dan `SkemaMasuk` di `app/(auth)/actions.ts` juga membuang field tambahan di luar `name`, `email`, dan `password`. Promosi ke `ADMIN` hanya dilakukan lewat skrip CLI server `prisma/jadikan-admin.ts`.
- **Variabel Lingkungan:** `BETTER_AUTH_SECRET` (acak 44 karakter via `openssl rand -base64 32`), `BETTER_AUTH_URL`, dan `DATABASE_URL` disimpan di `.env` (diabaikan Git lewat `.gitignore`) dengan templat kosong pada `.env.example`. Folder `.lab/` untuk cookie uji sementara juga diabaikan Git.

---

## 2. Matriks Akses & Kontrol Kepemilikan (`lib/otorisasi.ts`)

Aplikasi menerapkan prinsip **deny-by-default**: setiap izin hanya diberikan kepada peran yang terdaftar secara eksplisit pada matriks `IZIN`.

| Izin (`resource:aksi`) | Tamu (tanpa sesi) | `PENGGUNA` | `ADMIN` | Aturan Kepemilikan (`pemilikId`) | Kode Penolakan |
|---|---|---|---|---|---|
| `item:buat` | Ditolak | Diizinkan | Diizinkan | `pemilikId` selalu diisi dari `p.id` sesi server | `401` (tanpa sesi) / `403` (tanpa izin) |
| `item:kelola-semua` | Ditolak | Ditolak (hanya milik sendiri: `{ pemilikId: p.id }`) | Diizinkan (`{}`) | `PENGGUNA` dibatasi `cakupanItem(p) = { pemilikId: p.id }` | `401` (tanpa sesi) / `404` (milik orang lain, anti-IDOR) |
| `pengguna:lihat` | Ditolak | Ditolak | Diizinkan | Tidak berlaku (akses daftar seluruh pengguna DTO minimal) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |
| `pengguna:ubah-peran` | Ditolak | Ditolak | Diizinkan | Tidak dapat diisi dari payload pendaftaran (`input: false`) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |

- **Penegakan Berlapis di Server:**
  - `proxy.ts` melakukan pengalihan optimistik berbasis cookie (`getSessionCookie`) hanya untuk UX pada `/dasbor/:path*` dan `/admin/:path*`.
  - `lib/dal.ts` (`import 'server-only'`) memverifikasi sesi ke basis data melalui `ambilSesi()` dan `sesiWajib()`.
  - `lib/layanan/item.ts`, `app/dasbor/actions.ts`, `app/api/v1/items/[id]/route.ts`, dan `app/api/v1/pengguna/route.ts` menegakkan pemeriksaan sesi, izin (`boleh`), dan kepemilikan (`cakupanItem(p)`) langsung di server.

---

## 3. Identifikasi Risiko & Kontrol Mitigasi (OWASP Top 10:2025)

| Kategori OWASP Top 10:2025 | Ancaman pada Produk | Kontrol Mitigasi & Alasan Pemilihan | Bukti Implementasi |
|---|---|---|---|
| **A01:2025 — Broken Access Control** | IDOR saat `PENGGUNA` mengubah/menghapus `CatalogItem` milik pengguna lain; akses daftar pengguna oleh non-admin; injeksi `role=ADMIN` saat registrasi. | Filter kepemilikan `where: { id, ...cakupanItem(p) }` pada `updateMany`/`deleteMany`, mengembalikan `404 Not Found` (bukan `403`) agar tidak membocorkan keberadaan ID; `boleh(p, 'pengguna:lihat')` untuk endpoint admin; `input: false` pada `role`. | `lib/otorisasi.ts`, `lib/layanan/item.ts`, `app/api/v1/items/[id]/route.ts`, `app/api/v1/pengguna/route.ts`, `docs/bukti/a01-sesudah.txt` |
| **A02:2025 — Security Misconfiguration** | Kebocoran `.env` / cookie uji ke Git; penerimaan field liar (*mass assignment*) pada JSON API; kebocoran stack trace pada respons error. | `.env*` dan `.lab/` diabaikan di `.gitignore`; validasi `z.strictObject` menolak field tambahan (`422`); format kesalahan standar RFC 9457 (`Problem Details`) menyembunyikan detail internal. | `.gitignore`, `.env.example`, `src/lib/http/problem-details.ts`, `app/api/v1/items/[id]/route.ts` |
| **A04:2025 — Cryptographic Failures** | Penyimpanan kata sandi plaintext; kebocoran nama pasien mentah dan catatan klinis. | Kata sandi di-hash dengan `scrypt` + `BETTER_AUTH_SECRET` acak 44 karakter; pseudonimisasi identitas pasien dengan HMAC-SHA-256 dan enkripsi rekam medis AES-256-GCM tetap dipertahankan dari v0.1/v0.2. | `lib/auth.ts`, `src/crypto/patientCrypto.ts`, `src/crypto/aeadCrypto.ts` |
| **A05:2025 — Injection** | SQL Injection pada pencarian `GET /api/v1/items?q=` yang membocorkan item `aktif: false`; Stored XSS pada halaman detail `/catalog/[id]` melalui `dangerouslySetInnerHTML`. | Mengganti `$queryRawUnsafe` dengan query builder terparameterisasi Prisma `findMany` + validasi Zod `q.max(50)`; mengganti `dangerouslySetInnerHTML` menjadi rendering teks React `{item.deskripsi}` sehingga tag HTML otomatis di-escape. | `lib/dal/item.ts`, `app/api/v1/items/route.ts`, `app/catalog/[id]/page.tsx`, `docs/bukti/a05-sql-sesudah.txt`, `docs/bukti/a05-xss-sesudah.txt` |
| **A07:2025 — Authentication Failures** | Cookie palsu lolos pemeriksaan `proxy.ts`; enumerasi akun lewat pesan error login; penyisipan peran saat login/daftar. | `lib/dal.ts` selalu memverifikasi token sesi ke PostgreSQL (`auth.api.getSession`); Server Action `masuk` mengembalikan pesan netral `"Email atau kata sandi salah."` baik saat gagal validasi maupun kredensial salah. | `lib/dal.ts`, `app/(auth)/actions.ts`, `proxy.ts` |
| **A09:2025 — Security Logging & Alerting Failures** | Percobaan akses IDOR/tidak sah tidak tercatat untuk penelusuran insiden. | Pencatatan terstruktur `catatKejadian('akses_ditolak', { userId, itemId, rute })` tanpa mencatat token sesi atau kata sandi saat `updateMany` mengembalikan `count === 0`. | `lib/audit.ts`, `app/api/v1/items/[id]/route.ts` |

---

## 4. Laporan Pengujian Keamanan

Seluruh pengujian menggunakan data sintetis (`@contoh.test` dan pasien/katalog sintetis pada database uji `produk_test` / `aegismed_db` lokal).

| No | Skenario Pengujian | Hasil yang Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|
| 1 | `DELETE /api/v1/items/[id]` & `PATCH /api/v1/items/[id]` tanpa sesi | `401 Unauthorized` (`application/problem+json`) | `401` | Lulus |
| 2 | `GET /api/v1/pengguna` tanpa sesi | `401 Unauthorized` | `401` | Lulus |
| 3 | `GET /api/v1/pengguna` dengan sesi `PENGGUNA` (`a@contoh.test`) | `403 Forbidden` | `403` | Lulus |
| 4 | `GET /api/v1/pengguna` dengan sesi `ADMIN` (`admin@contoh.test`) | `200 OK` (DTO minimal `{ id, name, email, role }`) | `200 OK` | Lulus |
| 5 | IDOR: `PENGGUNA` Budi mengubah/menghapus item milik Ani (API & Server Action `hapusItem`) | `404 Not Found` / `"Item tidak ditemukan."`, data Ani tetap utuh | `404` / `"Item tidak ditemukan."`, sisa baris `1` | Lulus |
| 6 | `ADMIN` mengubah/menghapus item milik Ani | `200 OK` (`PATCH`) / `204` (`DELETE`) | `200` / `204` | Lulus |
| 7 | Injeksi peran `{"role":"ADMIN"}` ke `POST /api/auth/sign-up/email` | Ditolak atau tersimpan sebagai `PENGGUNA` | Tersimpan dengan `role: "PENGGUNA"` | Lulus |
| 8 | Akses `GET /dasbor` dengan cookie palsu `better-auth.session_token=palsu123` | `proxy.ts` meloloskan ke server, `sesiWajib()` mengalihkan ke `/masuk` | Memicu `NEXT_REDIRECT` ke `/masuk` | Lulus |
| 9 | SQL Injection `q=%' OR 1=1-- ` ke `GET /api/v1/items` | Mengembalikan array kosong `[]`, item `aktif: false` tidak bocor | `[]` | Lulus |
| 10 | Stored XSS `<img src="x" onerror="alert('XSS')">` pada `/catalog/[id]` | Dirender sebagai teks biasa (di-escape React), tidak mengeksekusi skrip | Dirender sebagai string `children` React | Lulus |

---

## 5. Keterbatasan Implementasi & Risiko Residual (Rencana Final Project)

1. **Belum Ada Rate Limiting:** Endpoint autentikasi (`/api/auth/*`) dan API (`/api/v1/*`) belum memiliki pembatasan laju permintaan (*rate limiting*), sehingga masih rentan terhadap *brute-force* atau *credential stuffing* jika diekspos ke publik.
2. **Endpoint Pasien v0.2 (`GET/POST /api/v1/patients`):** Sebagian endpoint pasien dari Milestone 2 belum dimigrasikan ke `sesiWajib()`/`ambilSesi()` berbasis Better Auth (masih menggunakan `bacaSesi` pada jalur tertentu); perlu penyatuan penuh pada Final Project.
3. **Verifikasi Email & MFA:** Pendaftaran belum mewajibkan verifikasi email maupun autentikasi multifaktor (MFA) untuk akun `ADMIN`.
4. **Skrip Linting & Pengujian Browser E2E:** Skrip `npm run lint` belum tersedia di `package.json`, dan tangkapan layar browser otomatis untuk Stored XSS belum dijalankan karena Chrome DevTools remote debugging belum aktif di lingkungan lokal.
5. **Pencatatan Audit Masih ke `stdout`:** `catatKejadian` di `lib/audit.ts` saat ini menulis ke log konsol (`console.warn`), belum disimpan ke tabel audit persisten atau sistem SIEM.
