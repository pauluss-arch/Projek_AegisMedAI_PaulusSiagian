# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

**Nama/NIM :** Paulus Roberto Apolos Siagian  
**Repositori :** https://github.com/pauluss-arch/Projek_AegisMedAI_PaulusSiagian  
**Produk :** AegisMed AI — Clinical Decision Support System (CDSS)  
**Paket Autentikasi :** `better-auth@1.7.30` (diverifikasi dengan `npm ls better-auth`)  
**Lingkungan :** Next.js 16.4.2, Prisma ORM 7.10.1, PostgreSQL 17.11, Zod 4.6.7, Vitest 5.1.2

---

## 1. Rancangan Autentikasi

- **Metode Masuk:** Autentikasi berbasis email dan kata sandi (`emailAndPassword.enabled: true`) melalui `lib/auth.ts` dengan adaptor Prisma (`prismaAdapter(prisma, { provider: 'postgresql' })`) dan plugin `nextCookies()` sebagai elemen terakhir array `plugins`.
- **Sesi & Cookie:** Sesi disimpan di basis data PostgreSQL pada model `Session` (masa berlaku bawaan Better Auth 7 hari) dan dikirim ke browser melalui cookie `better-auth.session_token` bertanda `httpOnly` agar tidak dapat dibaca oleh JavaScript sisi klien.
- **Hashing Kata Sandi:** Better Auth menggunakan fungsi derivasi kunci `scrypt` secara bawaan dengan batas panjang kata sandi `minPasswordLength: 8` dan `maxPasswordLength: 128` karakter.
- **Pembuatan Akun `ADMIN`:** Akun baru selalu dibuat dengan peran bawaan `PENGGUNA`. Promosi ke `ADMIN` hanya dapat dilakukan secara manual melalui skrip server `prisma/jadikan-admin.ts`:
  ```bash
  npx tsx prisma/jadikan-admin.ts admin@contoh.test
  ```
- **Proteksi Kolom `role` (`input: false`):** Pada `lib/auth.ts`, `user.additionalFields.role` dikonfigurasi dengan `type: ['PENGGUNA', 'ADMIN']`, `defaultValue: 'PENGGUNA'`, `required: false`, dan `input: false`. Selain itu, skema Zod `SkemaDaftar` dan `SkemaMasuk` di `app/(auth)/actions.ts` hanya mengambil `name`, `email`, dan `password` sehingga field `role` pada payload pendaftaran selalu dibuang.

---

## 2. Matriks Akses

Matriks akses berbasis **deny-by-default** didefinisikan di `lib/otorisasi.ts` (tanpa dependensi server) dan juga didokumentasikan di `docs/keamanan.md`:

| Izin (`resource:aksi`) | Tamu (tanpa sesi) | `PENGGUNA` | `ADMIN` | Aturan Kepemilikan (`pemilikId`) | Kode Penolakan |
|---|---|---|---|---|---|
| `item:buat` | Ditolak | Diizinkan | Diizinkan | `pemilikId` selalu diisi dari `p.id` sesi server | `401` (tanpa sesi) / `403` (tanpa izin) |
| `item:kelola-semua` | Ditolak | Ditolak (hanya milik sendiri: `{ pemilikId: p.id }`) | Diizinkan (`{}`) | `PENGGUNA` dibatasi `cakupanItem(p) = { pemilikId: p.id }` | `401` (tanpa sesi) / `404` (milik orang lain, anti-IDOR) |
| `pengguna:lihat` | Ditolak | Ditolak | Diizinkan | Tidak berlaku (akses daftar seluruh pengguna DTO minimal) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |
| `pengguna:ubah-peran` | Ditolak | Ditolak | Diizinkan | Tidak dapat diisi dari payload pendaftaran (`input: false`) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |

- **Aturan Kepemilikan (`pemilikId`):** Model `CatalogItem` memiliki kolom opsional `pemilikId String?` yang berelasi ke `User` (`onDelete: Cascade`) dan terindeks (`@@index([pemilikId])`). Fungsi `cakupanItem(p)` mengembalikan `{}` jika `boleh(p, 'item:kelola-semua')` bernilai `true` (`ADMIN`), dan `{ pemilikId: p.id }` untuk `PENGGUNA`.

---

## 3. Penegakan di Server

Seluruh pemeriksaan keamanan ditegakkan di server melalui Data Access Layer (`lib/dal.ts` dengan `import 'server-only'`) dan layanan domain (`lib/layanan/item.ts` dengan `import 'server-only'`):

| Titik Masuk | Lapisan Sesi | Lapisan Izin | Lapisan Kepemilikan |
|---|---|---|---|
| `app/dasbor/page.tsx` | `sesiWajib()` (`redirect('/masuk')` jika null) | Tersirat (wajib login) | `daftarItemMilik(pengguna)` memakai `cakupanItem(p)` |
| `app/dasbor/actions.ts` (`buatItem`) | `ambilSesi()` | `boleh(p, 'item:buat')` | `buatItemMilik(p, data)` memaksa `pemilikId: p.id` |
| `app/dasbor/actions.ts` (`hapusItem`) | `ambilSesi()` | `hapusItemMilik(p, id)` | `deleteMany({ where: { id, ...cakupanItem(p) } })` |
| `app/api/v1/items/[id]/route.ts` (`GET`, `PATCH`, `DELETE`) | `ambilSesi()` -> `401` | Validasi `id` (`400`) & payload (`400`/`422`) | `cakupanItem(p)` / `hapusItemMilik(p, id)` -> `404` jika bukan milik |
| `app/api/v1/pengguna/route.ts` (`GET`) | `ambilSesi()` -> `401` | `boleh(p, 'pengguna:lihat')` -> `403` | DTO minimal `{ id, name, email, role }` |

- **Peran Optimistik `proxy.ts` dan Uji Cookie Palsu:** `proxy.ts` di akar proyek menggunakan `getSessionCookie(request)` pada matcher `['/dasbor/:path*', '/admin/:path*']` untuk mengalihkan pengguna tanpa cookie ke `/masuk` (tanpa menyentuh `/masuk`, `/daftar`, atau `/api/auth`). Saat diuji dengan cookie palsu `Cookie: better-auth.session_token=palsu123` ke `GET http://localhost:3000/dasbor`, `proxy.ts` meloloskan permintaan secara optimistik ke Server Component, lalu `sesiWajib()` di `lib/dal.ts` memverifikasi sesi ke basis data melalui `auth.api.getSession` dan memicu `NEXT_REDIRECT` ke `/masuk` karena token tidak terdaftar di tabel `session`.

---

## 4. Bukti Uji Akses Tidak Sah

### 4.1 Tabel Skenario Uji Otomatis (10 Uji Baru)

| Berkas Uji | Skenario | Harapan | Hasil |
|---|---|---|---|
| `tests/api/aksesitem.test.ts` | `DELETE /api/v1/items/[id]` tanpa sesi | `401` | Lulus |
| `tests/api/aksesitem.test.ts` | `DELETE /api/v1/items/[id]` oleh pengguna lain `B` (IDOR) | `404` | Lulus |
| `tests/api/aksesitem.test.ts` | `DELETE /api/v1/items/[id]` oleh pemilik `A` | `204` | Lulus |
| `tests/api/aksesitem.test.ts` | `DELETE /api/v1/items/[id]` oleh `ADMIN` | `204` | Lulus |
| `tests/api/aksesitem.test.ts` | `GET /api/v1/pengguna` tanpa sesi | `401` | Lulus |
| `tests/api/aksesitem.test.ts` | `GET /api/v1/pengguna` oleh `PENGGUNA` `A` | `403` | Lulus |
| `tests/api/aksesitem.test.ts` | `GET /api/v1/pengguna` oleh `ADMIN` | `200` | Lulus |
| `tests/aksi/hapus-item.test.ts` | `hapusItem` tanpa sesi | Error sesi, sisa baris `1` | Lulus |
| `tests/aksi/hapus-item.test.ts` | `hapusItem` oleh pengguna lain `B` (IDOR) | `"Item tidak ditemukan."`, sisa baris `1` | Lulus |
| `tests/aksi/hapus-item.test.ts` | `hapusItem` oleh pemilik `A` | Sukses (`undefined`), sisa baris `0` | Lulus |

### 4.2 Keluaran `npx vitest run` (Seluruh 6 Berkas / 32 Uji Lulus, Termasuk 10 Uji Otorisasi)

```text
 ✓ tests/api/aksesitem.test.ts (7 tests)
 ✓ tests/aksi/hapus-item.test.ts (3 tests)
 ✓ tests/api/patients.test.ts (10 tests)
 ✓ tests/api/patients-id.test.ts (6 tests)
 ✓ tests/eksternal/cuaca.test.ts (4 tests)
 ✓ tests/api/cuaca.test.ts (2 tests)

 Test Files  6 passed (6)
      Tests  32 passed (32)
```

### 4.3 Keluaran Uji Regresi IDOR (`cakupanItem` Sementara Mengembalikan `{}`)

```text
FAIL  tests/aksi/hapus-item.test.ts > Server Action hapusItem > pengguna lain B (IDOR) mendapat Item tidak ditemukan dan item tetap ada
AssertionError: expected undefined to be 'Item tidak ditemukan.' // Object.is equality

FAIL  tests/api/aksesitem.test.ts > Matriks Akses API Item dan Pengguna > DELETE /api/v1/items/[id] > pengguna lain B / IDOR (404)
AssertionError: expected 204 to be 404 // Object.is equality

Test Files  2 failed | 4 passed (6)
     Tests  2 failed | 30 passed (32)
```

### 4.4 Keluaran `curl -i` ke `/api/v1/pengguna` dan Uji Injeksi `role=ADMIN`

```text
=== 1. GET /api/v1/pengguna (Tanpa Cookie -> 401) ===
HTTP/1.1 401 Unauthorized
content-type: application/problem+json
{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Autentikasi diperlukan."}

=== 2. GET /api/v1/pengguna (Cookie PENGGUNA a@contoh.test -> 403) ===
HTTP/1.1 403 Forbidden
content-type: application/problem+json
{"type":"about:blank","title":"Forbidden","status":403,"detail":"Hanya ADMIN yang berhak melihat daftar pengguna."}

=== 3. GET /api/v1/pengguna (Cookie ADMIN admin@contoh.test -> 200) ===
HTTP/1.1 200 OK
content-type: application/json
{"data":[{"id":"bfMzU5dTVZMXXy7hBXjoNK3Z25j5biIk","name":"Pengguna A","email":"a@contoh.test","role":"PENGGUNA"},{"id":"VuVlvACkxJdTFkcZkHI8QhNPZdvofcjp","name":"Pengguna B","email":"b@contoh.test","role":"PENGGUNA"},{"id":"XLnvxjPHmLEtqjXknqEidWR9Cz2VO6GS","name":"Admin Uji","email":"admin@contoh.test","role":"ADMIN"},{"id":"ie9Q6GhSA5KSCDE6DOnOwqVYVse1DVkh","name":"Penguji Injeksi","email":"injeksi@contoh.test","role":"PENGGUNA"}]}

=== 4. Uji Injeksi Peran POST /api/auth/sign-up/email dengan {"role":"ADMIN"} ===
HTTP/1.1 200 OK
{"token":"<redacted>","user":{"name":"Penguji Injeksi","email":"injeksi@contoh.test","emailVerified":false,"image":null,"role":"PENGGUNA","id":"ie9Q6GhSA5KSCDE6DOnOwqVYVse1DVkh"}}
```
*(Token sesi dan nilai cookie disamarkan agar tidak ada kredensial yang bocor ke dokumentasi.)*

---

## 5. Keputusan Teknis

1. **Better Auth 1.x dibanding Auth.js v5:** Better Auth `1.7.30` menyediakan `prismaAdapter` terintegrasi untuk Prisma 7, manajemen skema CLI (`npx auth@latest generate`), hashing `scrypt` bawaan, `nextCookies()` untuk App Router/Server Actions, serta opsi `additionalFields` dengan `input: false` yang langsung menutup celah *mass assignment* pada atribut `role`.
2. **Status `404` dibanding `403` untuk Objek Milik Pengguna Lain (Anti-IDOR):** Mengembalikan `403 Forbidden` saat pengguna `B` mengakses ID milik `A` membocorkan informasi bahwa ID tersebut ada di basis data (*existence oracle*). Dengan menyaring langsung melalui klausa `where: { id, ...cakupanItem(p) }` dan mengembalikan `404 Not Found` saat `count === 0`, perilaku sistem identik antara ID yang tidak ada dan ID milik orang lain.

---

## 6. Kendala dan Penyelesaian

- **PostgreSQL Lokal Tidak Aktif & Drift Migrasi Awal:** Uji Vitest awal gagal terhubung ke port `5433`, dan `prisma migrate dev` mendeteksi *drift* pada `aegismed_db`. Diselesaikan dengan menyalakan instance PostgreSQL lokal (`D:/pg_medic`), melakukan `prisma migrate reset` pada database development (dengan persetujuan eksplisit), lalu menjalankan `prisma migrate dev --name authdan-pemilik`, `prisma generate`, dan `dotenv -e .env.test -- prisma migrate deploy`.
- **Impor `server-only` pada `lib/prisma.ts` saat `npx auth@latest generate`:** CLI Better Auth gagal membaca konfigurasi ketika `import 'server-only'` aktif. Impor tersebut dilepas sementara saat proses generate skema lalu dikembalikan segera setelahnya.
- **Konflik Rute `/masuk` & Tipe `CatalogItem.id`:** Berkas lama `app/masuk/*` diganti ke `app/(auth)/masuk/*` agar tidak bentrok rute. Karena model `CatalogItem` pada proyek ini memakai `id String @default(cuid())`, validasi `id` pada `app/dasbor/actions.ts` dan `app/api/v1/items/[id]/route.ts` menggunakan string non-kosong Zod agar kompatibel dengan `cuid()`.
- **Sertifikat SSL GitHub (`SEC_E_UNTRUSTED_ROOT`) pada Jaringan Lokal:** `git fetch` dan `curl` ke GitHub di terminal ditolak oleh Schannel Windows. Untuk skrip dan verifikasi lokal digunakan Node/endpoint `localhost` dengan `--noproxy localhost,127.0.0.1` tanpa menonaktifkan verifikasi TLS.

---

## 7. Catatan Pemanfaatan AI

- **Peran AI:** Asisten AI digunakan untuk membantu penyusunan konfigurasi `lib/auth.ts`, `lib/otorisasi.ts`, `lib/dal.ts`, `lib/layanan/item.ts`, komponen formulir, Route Handler API, serta rangkaian pengujian Vitest (`tests/datauji.ts`, `tests/api/aksesitem.test.ts`, `tests/aksi/hapus-item.test.ts`).
- **Cara Verifikasi:** Seluruh hasil diverifikasi langsung melalui eksekusi nyata di workspace:
  - `npx tsc --noEmit` (lulus tanpa error tipe).
  - `npx vitest run` (seluruh 6 berkas / 32 uji lulus, ditambah uji regresi IDOR yang terbukti gagal saat `cakupanItem` dilonggarkan sementara).
  - Pengujian HTTP langsung (`curl -i`) terhadap `POST /api/auth/sign-up/email` (injeksi `role: "ADMIN"` menghasilkan `PENGGUNA`), `GET /api/v1/pengguna` (`401`/`403`/`200`), dan `GET /dasbor` dengan cookie palsu.
