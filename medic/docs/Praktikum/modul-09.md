# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

**Nama/NIM :** Paulus Roberto Apolos Siagian  
**Repositori :** https://github.com/pauluss-arch/Projek_AegisMedAI_PaulusSiagian  
**Produk :** AegisMed AI — Clinical Decision Support System (CDSS)  
**Lingkungan :** Next.js 16.4.2 (Cache Components & Partial Prefetching), Prisma ORM 7.10.1, PostgreSQL 17.11, Zod 4.6.7, Vitest 5.1.2, Node.js

---

## 1. Layanan Eksternal

### 1.1 Spesifikasi Layanan
- **Nama layanan:** Open-Meteo Weather Forecast API
- **URL dokumentasi:** https://open-meteo.com/en/docs
- **Data yang diambil:** Suhu udara saat ini dalam derajat Celsius (`current.temperature_2m`, dipetakan ke `suhuC`) dan stempel waktu pengukuran (`current.time`, dipetakan ke `waktu`) untuk koordinat default kampus (`latitude = -6.23`, `longitude = 106.78`, `timezone = Asia/Jakarta`).
- **Ketentuan pemakaian:** Layanan publik non-komersial tanpa API key untuk akses wajar; aplikasi hanya mengirim parameter koordinat default dan tidak pernah mengirimkan data pasien atau kredensial ke layanan pihak ketiga.

### 1.2 Konfigurasi Variabel Lingkungan
Nama variabel lingkungan yang digunakan oleh modul layanan eksternal dan basis data (tanpa nilai rahasia):
- `DATABASE_URL` — string koneksi PostgreSQL (pengembangan pada `.env` ke `aegismed_db`, pengujian pada `.env.test` ke `produk_test`).
- `CUACA_API_URL` — endpoint dasar API cuaca (`https://api.open-meteo.com/v1/forecast` pada `.env.local`, dan `https://api.open-meteo.invalid/v1/forecast` pada `.env.test`).
- `CUACA_API_KEY` — disiapkan sebagai komentar opsional bila berpindah ke layanan cuaca yang memerlukan kunci API.

Isi berkas [`medic/.env.example`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/.env.example):

```dotenv
DATABASE_URL=
CUACA_API_URL=
CUACA_API_KEY=
```

Pada [`medic/.gitignore`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/.gitignore), pola `.env*` diikuti oleh `!.env.example` agar hanya template nama variabel yang terlacak Git, sedangkan `.env`, `.env.local`, dan `.env.test` tetap terabaikan.

### 1.3 Timeout, Validasi, dan Fallback
Implementasi berada pada [`medic/lib/eksternal/cuaca.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/lib/eksternal/cuaca.ts) dan [`medic/app/api/v1/cuaca/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/cuaca/route.ts):
- **Isolasi server:** Baris pertama `lib/eksternal/cuaca.ts` memakai `import "server-only"` sehingga tidak dapat diimpor dari Client Component.
- **Timeout & anti-cache:** Pemanggilan `fetch(url, { signal: AbortSignal.timeout(3000), cache: 'no-store' })` membatasi waktu tunggu maksimal 3 detik dan memastikan data cuaca selalu diambil baru.
- **Validasi skema:** Respons JSON divalidasi dengan `responsCuacaSchema.safeParse(...)` (`{ current: { time: z.string(), temperature_2m: z.number() } }`).
- **Fallback (fail-safe):** Fungsi `ambilCuaca()` tidak melempar galat; status HTTP non-OK (`!response.ok`), format respons yang berubah (`!parsed.success`), atau pengecualian jaringan/timeout (`catch`) dicatat ringkas lewat `console.error(...)` dan mengembalikan `null`. Pada Route Handler `GET /api/v1/cuaca`, nilai `null` dipetakan menjadi respons `503 Service Unavailable` memakai helper `problem()` (`Content-Type: application/problem+json`), sedangkan respons `200 OK` menyertakan header `Cache-Control: no-store`.

### 1.4 Keluaran `curl -i` (`200` dan `503`)
Sumber catatan pengujian di [`medic/notes/modul-09-bukti.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/notes/modul-09-bukti.md):

```http
# Kondisi normal (CUACA_API_URL=https://api.open-meteo.com/v1/forecast)
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
cache-control: no-store
content-type: application/json
Date: Thu, 10 Dec 2026 07:50:15 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"suhuC":30.6,"waktu":"2026-12-10T14:45"}
```

```http
# Simulasi gangguan (CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast)
HTTP/1.1 503 Service Unavailable
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 10 Dec 2026 07:50:49 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}
```

Log server saat simulasi gangguan: `cuaca: gagal TypeError`.

```http
# Setelah pemulihan CUACA_API_URL dan restart dev server
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
cache-control: no-store
content-type: application/json
Date: Thu, 10 Dec 2026 07:51:21 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"suhuC":30.6,"waktu":"2026-12-10T14:45"}
```

---

## 2. Strategi Cache

### 2.1 Konfigurasi [`medic/next.config.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/next.config.ts)

```ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: '/katalog', destination: '/catalog', permanent: true },
      { source: '/katalog/:path*', destination: '/catalog', permanent: true },
    ];
  },
};

export default nextConfig;
```

### 2.2 Pemetaan Data Bersama vs Per Pengguna / Dinamis

| Jenis Data | Fungsi / Sumber | Direktif & Profil `cacheLife` | `cacheTag` | Fungsi Pembatalan |
|---|---|---|---|---|
| **Data bersama (katalog alat klinis)** | `daftarCatalogItemPublik()` di `lib/layanan/catalog-item.ts` | `'use cache'`, `cacheLife('hours')` | `'catalog-item'` | `revalidateTag('catalog-item', 'max')` di `POST/PATCH/DELETE` `/api/catalog/**`, `/api/documents/**`, serta `simpanItem` & `hapusItemAction` (`app/catalog/actions.ts`, ditambah `revalidatePath('/catalog')`) |
| **Data per pengguna (sesi login)** | `bacaSesi()` di `lib/sesi.ts` | Tidak di-cache di server (membaca `cookies()` setelah `await connection()`, dibungkus batas `loading.tsx` pada tiap segmen) | — | Mutasi cookie sesi pada `masuk` (`app/masuk/actions.ts`) & `keluar` (`app/catalog/actions.ts`) |
| **Data rekam medis pasien** | `getPatients()`, `getPatientById()` (`app/actions/patientActions.ts`) & API `/api/v1/patients/**` | Tidak di-cache dengan `'use cache'` pada Server Action | `'patients'` (disiapkan pada Route Handler mutasi) | `revalidatePath('/', '/clinical-tools', '/assessments/[id]')` di Server Actions; `revalidateTag('patients', 'max')` di `POST/PATCH/DELETE` `/api/v1/patients/**` |
| **Data eksternal cuaca** | `ambilCuaca()` di `lib/eksternal/cuaca.ts` & `<KartuCuaca />` | Tidak di-cache (`cache: 'no-store'`, dirender di dalam `<Suspense>`) | — | Diambil segar pada setiap permintaan |

### 2.3 Hasil Pengamatan Empat Waktu `"Data diambil pukul HH.MM.SS WIB"`
Pengamatan manual pada halaman `/catalog` di browser (3 kali muat ulang awal, eksekusi `PATCH /api/catalog/cmw3oynb200028kv3322hpqqu`, lalu 2 kali muat ulang setelahnya):

| Tahap Pengamatan Browser | Waktu `"Data diambil pukul ... WIB"` | Status Item yang Diuji (`AI Diagnosis Engine`) | Keterangan |
|---|---|---|---|
| Muat ulang ke-1 (sebelum `PATCH`) | [ISI: HH.MM.SS WIB] | [ISI: Active / Inactive] | Cache awal terbentuk |
| Muat ulang ke-2 (sebelum `PATCH`) | [ISI: HH.MM.SS WIB] | [ISI: sama dengan ke-1] | Dilayani dari cache (`'use cache'`) |
| Muat ulang ke-3 (sebelum `PATCH`) | [ISI: HH.MM.SS WIB] | [ISI: sama dengan ke-1] | Dilayani dari cache (`'use cache'`) |
| Muat ulang ke-1 (sesudah `PATCH`) | [ISI: HH.MM.SS WIB] | [ISI: masih status lama] | Perilaku *stale-while-revalidate* (`revalidateTag(..., 'max')`) memicu regenerasi di latar belakang |
| Muat ulang ke-2 (sesudah `PATCH`) | [ISI: HH.MM.SS WIB] | [ISI: status baru setelah PATCH] | Menampilkan hasil regenerasi cache terbaru |

*(Catatan: Pada verifikasi otomatis dev server lewat `curl` sebelum mutasi, dua permintaan berturut-turut ke `/catalog` menampilkan stempel waktu identik `15.06.04 WIB`.)*

---

## 3. Kondisi Antarmuka

Halaman `/catalog` ([`medic/app/catalog/page.tsx`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/catalog/page.tsx)) memisahkan UI memuat, kegagalan parsial layanan eksternal, dan batas galat segmen:

1. **Kondisi Memuat (`loading.tsx` & `<Suspense>`):**
   - Segmen [`medic/app/catalog/loading.tsx`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/catalog/loading.tsx) menampilkan `<main aria-busy="true">`, teks aksesibilitas `sr-only` `"Memuat katalog…"`, serta grid kerangka `grid gap-4 sm:grid-cols-2` beranimasi `animate-pulse`, sementara `<KartuCuaca />` dibungkus `<Suspense>` dengan fallback `"Memuat suhu kampus…"`.
   - [ISI: Sisipkan tangkapan layar kondisi memuat / skeleton `loading.tsx`]

2. **Kondisi Sebagian (`KartuCuaca` gagal, katalog tetap tampil):**
   - Saat `CUACA_API_URL` diarahkan sementara ke `https://api.open-meteo.invalid/v1/forecast`, daftar item katalog tetap tampil dari database/cache sedangkan `KartuCuaca` menampilkan kotak peringatan amber (`role="status"`): `"Data suhu kampus belum tersedia. Katalog tetap dapat digunakan."`.
   - [ISI: Sisipkan tangkapan layar Kondisi (a) — tampilan sebagian saat layanan cuaca gagal]

3. **Kondisi Galat (`error.tsx`) dan Pemulihan (`Coba lagi`):**
   - Saat disimulasikan galat render dengan `throw new Error('uji error.tsx')`, [`medic/app/catalog/error.tsx`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/catalog/error.tsx) menangkap error melalui Error Boundary (`role="alert"`), mencatat `console.error('galat katalog', error.digest)`, menampilkan pesan `"Katalog gagal dimuat"` dan `"Periksa koneksi Anda, lalu coba lagi."`, serta tombol `"Coba lagi"` yang memanggil `reset()` (`retry()`).
   - [ISI: Sisipkan tangkapan layar Kondisi (b) — tampilan `error.tsx` setelah Dev Overlay ditutup]
   - [ISI: Sisipkan tangkapan layar Kondisi (c) — tampilan katalog pulih setelah menekan tombol "Coba lagi"]

---

## 4. Pengujian API

### 4.1 Tabel Rencana & Hasil Pengujian (Berdasarkan [`docs/api/openapi.yaml`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/api/openapi.yaml))

| Endpoint | Skenario | Status & Header Harapan (`openapi.yaml`) | Hasil Aktual (`npm run test:run`) |
|---|---|---|---|
| `GET /api/v1/patients` | Daftar pasien (1 data sintetis dari `beforeEach`) | `200`, `application/json`, `{ data: [Patient], meta }` | **Lulus** (`200`) |
| `GET /api/v1/patients` | Query tidak valid (`limit=51`, `page=0`, `ageMin > ageMax`, `gender=lainnya`, `medicalRecordNum=SALAH`) — 5 kasus | `400`, `application/problem+json`, `ProblemDetails` | **Lulus** (5/5 kasus `400`) |
| `POST /api/v1/patients` | Buat pasien + diagnosis valid (`CreatePatientRequest`) | `201`, header `Location: /api/v1/patients/<uuid>`, `revalidateTag('patients', 'max')` | **Lulus** (`201`, `Location` sesuai) |
| `POST /api/v1/patients` | Body JSON rusak | `400`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`400`) |
| `POST /api/v1/patients` | Field wajib kosong (`name: ""`, `diseaseName: ""`) | `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`422`) |
| `POST /api/v1/patients` | Nilai enum `gender` di luar pilihan (`nonbinary`) | `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`422`) |
| `GET /api/v1/patients/[id]` | Detail pasien dengan UUID valid yang ada | `200`, `application/json`, `{ data: Patient }` | **Lulus** (`200`) |
| `GET /api/v1/patients/[id]` | UUID valid tidak ditemukan di basis data uji | `404`, `application/problem+json`, `ProblemDetails` | **Lulus** (`404`) |
| `PATCH /api/v1/patients/[id]` | Pembaruan `eGFR` dan `hasPenicillinAlg` valid | `200`, `application/json`, `revalidateTag('patients', 'max')` | **Lulus** (`200`) |
| `PATCH /api/v1/patients/[id]` | Nilai `eGFR` di luar rentang `5..150` (`999`) | `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`422`) |
| `DELETE /api/v1/patients/[id]` | Hapus pasien lalu `GET` ulang untuk memastikan hilang | `204` (tanpa body), `revalidateTag('patients', 'max')` → `GET` `404` | **Lulus** (`204` → `404`) |
| `DELETE /api/v1/patients/[id]` | Hapus UUID valid yang tidak ada | `404`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`404`) |
| `ambilCuaca()` (`lib/eksternal/cuaca.ts`) | 4 kasus unit test (`fetch` tiruan): 200 valid + `current=temperature_2m`, status 503, skema berubah, `TimeoutError` | Mengembalikan `{ suhuC, waktu }` pada kasus valid dan `null` pada 3 kasus gagal | **Lulus** (4/4 kasus) |
| `GET /api/v1/cuaca` | 2 kasus Route Handler (`ambilCuaca` tiruan): sukses & `null` | `200` (`Cache-Control: no-store`) dan `503` (`application/problem+json`) | **Lulus** (2/2 kasus) |

- **Verifikasi isolasi basis data pengembangan (`aegismed_db`):**
  - Jumlah baris sebelum pengujian: `patient: 1`, `diagnosis: 1`, `catalog: 3`
  - Jumlah baris sesudah pengujian: `patient: 1`, `diagnosis: 1`, `catalog: 3`
  - Seluruh operasi `deleteMany()` dan penyisipan sintetis hanya berjalan pada `produk_test` lewat `.env.test` dan `vitest.config.mts`.

### 4.2 Keluaran Terbaru `npm run test:run` dan Lint

Keluaran eksekusi terbaru `npx vitest run --reporter=verbose` (`npm run test:run`):

```text
 RUN  v5.1.2 D:/nyoba coding/Pemograman web/projek/medic

 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 200 mengembalikan daftar berisi satu pasien beserta metadata paginasi 434ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (limit melebihi maksimum 50) 17ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (page bernilai 0) 13ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (ageMin lebih besar dari ageMax) 12ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (gender di luar enum) 13ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (medicalRecordNum tidak sesuai pola) 11ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 201 membuat pasien baru, mengembalikan header Location, dan memanggil revalidateTag 27ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 400 untuk kasus galat (JSON rusak) tanpa memanggil revalidateTag 11ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (field wajib kosong (name dan diseaseNam…) tanpa memanggil revalidateTag 11ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (nilai enum gender di luar pilihan) tanpa memanggil revalidateTag 11ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > GET 200 mengembalikan detail pasien berdasarkan id 370ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > GET 404 saat UUID valid tidak ditemukan 17ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > PATCH 200 memperbarui eGFR dan hasPenicillinAlg serta memanggil revalidateTag 26ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > PATCH 422 saat data perubahan tidak valid (eGFR di luar batas 5..150) 13ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > DELETE 204 menghapus pasien lalu GET berikutnya mengembalikan 404 19ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > DELETE 404 saat UUID valid tidak ditemukan 22ms
 ✓ tests/eksternal/cuaca.test.ts > lib/eksternal/cuaca — ambilCuaca() > (a) respons valid mengembalikan { suhuC, waktu } dan URL memuat current=temperature_2m 59ms
 ✓ tests/eksternal/cuaca.test.ts > lib/eksternal/cuaca — ambilCuaca() > (b) status 503 dari layanan cuaca mengembalikan null 2ms
 ✓ tests/eksternal/cuaca.test.ts > lib/eksternal/cuaca — ambilCuaca() > (c) format respons berubah ({ current: { temp: "panas" } }) mengembalikan null 2ms
 ✓ tests/eksternal/cuaca.test.ts > lib/eksternal/cuaca — ambilCuaca() > (d) fetch melempar DOMException TimeoutError mengembalikan null 1ms
 ✓ tests/api/cuaca.test.ts > API /api/v1/cuaca > GET 200 mengembalikan data cuaca tiruan dengan header Cache-Control: no-store 11ms
 ✓ tests/api/cuaca.test.ts > API /api/v1/cuaca > GET 503 mengembalikan Problem Details application/problem+json saat ambilCuaca null 2ms

 Test Files  4 passed (4)
      Tests  22 passed (22)
   Start at  15:51:42
   Duration  5.65s
```

Keluaran pemeriksaan spesifikasi OpenAPI terbaru (`npx --yes @redocly/cli lint docs/api/openapi.yaml`):

```text
validating docs\api\openapi.yaml...
docs\api\openapi.yaml: validated in 95ms

Woohoo! Your API description is valid. 🎉
You have 3 warnings.
```

*(Tiga peringatan non-blokir berasal dari aturan default `info-license`, `no-server-example.com` karena URL pengembangan `http://localhost:3000/api/v1`, dan `operation-4xx-response` pada `GET /cuaca`. Pemeriksaan `npx tsc --noEmit` dan `npm run build` juga lulus dengan exit code `0`, sedangkan `npm run lint` belum tersedia karena skrip `lint` dan ESLint belum terpasang di `package.json`.)*

### 4.3 Tautan Koleksi Postman
- [ISI: Tautan koleksi Postman atau lokasi berkas ekspor Postman bila digunakan]

### 4.4 Bukti Uji Mutasi (Sebelum dan Sesudah)
- **Sebelum dikembalikan (mutasi sementara: validasi `POST` pada `app/api/v1/patients/route.ts` diubah dari `422` menjadi `400`):**

```text
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (field wajib kosong (name dan diseaseNam…) tanpa memanggil revalidateTag
 FAIL  tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (nilai enum gender di luar pilihan) tanpa memanggil revalidateTag
AssertionError: expected 400 to be 422 // Object.is equality

- Expected
+ Received

- 422
+ 400
```

- **Sesudah dikembalikan:** Baris mutasi dihapus kembali ke `validationProblem(...)`, `git diff medic/app/api/v1/patients/route.ts` dipastikan tidak menyisakan mutasi, dan eksekusi ulang `npm run test:run` meluluskan seluruh **22 dari 22 uji** (4 berkas uji).

---

## 5. Keputusan Teknis

1. **Pemilihan profil `cacheLife('hours')`:**
   Data katalog perangkat klinis (`CatalogItem`) jarang berubah dibanding data transaksi pasien maupun cuaca real-time. Memakai `cacheLife('hours')` pada `daftarCatalogItemPublik()` memangkas kueri PostgreSQL berulang pada setiap pemuatan `/catalog`, sementara pembaruan tetap langsung terpicu kapan pun terjadi mutasi melalui tag `'catalog-item'`.
2. **Pemilihan `revalidateTag(tag, 'max')` dibanding `{ expire: 0 }` atau `updateTag`:**
   Profil `'max'` menerapkan semantik *stale-while-revalidate*: permintaan pertama setelah mutasi segera menerima hasil cache lama yang tersedia sambil memicu regenerasi cache di latar belakang tanpa memblokir respons, dan permintaan kedua menampilkan data baru. Opsi `{ expire: 0 }` akan langsung memaksa penghapusan cache sinkron sehingga menunda respons permintaan berikutnya, sedangkan `updateTag()` di Next.js 16 hanya diperuntukkan bagi Server Actions (*read-your-own-writes*) dan tidak digunakan pada Route Handlers.
3. **Teknik tiruan (*mocking/stubbing*) dalam pengujian:**
   - `vi.mock(...)` mengganti modul pada tingkat *module loader* sebelum kode teruji mengimpornya, digunakan untuk `server-only` (menghindari galat impor di lingkungan Node Vitest), `next/cache` (`revalidateTag`, `cacheLife`, `cacheTag`), `lib/sesi` (`bacaSesi` agar tidak bergantung pada `cookies()` Next.js), serta `lib/eksternal/cuaca` pada uji unit Route Handler `/api/v1/cuaca`.
   - `vi.stubGlobal('fetch', vi.fn(...))` dan `vi.stubEnv('SESSION_SECRET', ...)` menimpa global/env runtime secara sementara (dan otomatis dipulihkan oleh `unstubGlobals: true` di `vitest.config.mts`), sehingga logika asli `ambilCuaca()` tetap dijalankan penuh tanpa memanggil server Open-Meteo sungguhan yang lambat, non-deterministik, atau sulit menyimulasikan *timeout* dan perubahan skema secara konsisten.

---

## 6. Kendala dan Penyelesaian

1. **Peringatan *Cache Components* (`blocking-route` / `blocking-prerender-*`) pada `next dev`:**
   Saat `cacheComponents: true` dan `partialPrefetching: true` diaktifkan, beberapa rute memicu galat prerender karena `bacaToken()` memanggil `Date.now()` setelah `cookies()`, segmen dinamis/autentikasi belum memiliki `loading.tsx` lokal, serta `NavLink` memanggil `usePathname()` di luar `<Suspense>` pada `RootLayout`. Diselesaikan dengan menambahkan `await connection()` sebelum `bacaSesi()` pada halaman App Router terkait, menambahkan `loading.tsx` pada segmen `assessments/[id]`, `masuk`, dan `clinical-tools`, serta membungkus `<NavLink>` di `app/layout.tsx` dalam `<Suspense>`.
2. **Perbedaan `server-only`, alias `@/`, dan entitas API di proyek:**
   Proyek tidak mendefinisikan alias `@/*` di `tsconfig.json` sehingga impor uji menggunakan path relatif (`../../lib/...`) dengan `vi.mock('server-only', () => ({}))` agar `lib/db.ts` dan `lib/eksternal/cuaca.ts` dapat dijalankan di Vitest `node`. Selain itu, API `/api/v1` pada Modul 8 mengelola `Patient` (bukan `CatalogItem`), sehingga uji API v1 disesuaikan sepenuhnya dengan skema `Patient`/`DiagnosisRecord` pada `prisma/schema.prisma` dan `docs/api/openapi.yaml`.
3. **Proxy lingkungan saat menguji `curl` lokal:**
   Permintaan `curl.exe` ke `http://localhost:3000` sempat diarahkan ke proxy lingkungan (`403 Port 3000 not allowed for HTTP`) dan diatasi dengan flag `--noproxy "*"`.
4. **Ketersediaan `npm run lint` dan `gh` CLI:**
   Skrip `lint` (ESLint) belum terkonfigurasi di `package.json` dan `gh` CLI belum terpasang di PATH terminal, sehingga verifikasi statis dilakukan lewat `npx tsc --noEmit`, `npm run build`, dan `npx @redocly/cli lint`.
5. **Kendala pribadi (bila ada):** [ISI: Catat kendala tambahan yang Anda alami saat pengamatan manual di browser atau Postman, atau tulis "Tidak ada kendala tambahan."]

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan:** Antigravity Coding Assistant — Gemini 4 Hydrogen (High).
- **Ringkasan perintah utama (*prompt*) per bagian:**
  1. *Persiapan & Inspeksi Awal:* Memetakan struktur proyek (`package.json`, `next.config.ts`, `prisma/schema.prisma`, `app/api/v1`, `docs/api/openapi.yaml`), menyiapkan Vitest dan basis data uji terpisah `produk_test` beserta `.env.test` dan skrip `db:test`.
  2. *Bagian 1 (Layanan Eksternal):* Memverifikasi konfigurasi `.env.local`/`.env.example`/`.gitignore`, `lib/eksternal/cuaca.ts`, Route Handler `app/api/v1/cuaca/route.ts`, skema OpenAPI `/cuaca`, serta menguji respons `200`, simulasi `503` (`.invalid`), dan `Redocly lint`.
  3. *Bagian 2 (Cache Components & Tag):* Mengaktifkan `cacheComponents` & `partialPrefetching`, menyelesaikan peringatan *blocking-route* di seluruh rute App Router, memverifikasi `daftarCatalogItemPublik()` dan `revalidateTag(..., 'max')`, serta menyusun panduan pengamatan cache dan `curl PATCH`.
  4. *Bagian 3 (Kondisi Antarmuka):* Memverifikasi `KartuCuaca.tsx`, `loading.tsx`, dan `error.tsx` pada `/catalog`, serta membantu simulasi tiga kondisi pengujian antarmuka (sebagian, galat, pemulihan) dan mengembalikan seluruh perubahan sementara.
  5. *Bagian 4 & 5 (Pengujian API, Uji Mutasi, & Dokumen Teknis):* Menyusun tabel rencana uji dari `openapi.yaml`, menulis `tests/api/patients.test.ts`, `tests/api/patients-id.test.ts`, `tests/eksternal/cuaca.test.ts`, dan `tests/api/cuaca.test.ts`, menjalankan uji mutasi `422` → `400`, memverifikasi isolasi `aegismed_db`, serta menyusun dokumen teknis ini.
- **Bagian yang digunakan:** Membantu audit rute *Cache Components*, perbaikan `Suspense`/`loading.tsx`/`connection()`, penyusunan skenario uji Vitest sesuai kontrak OpenAPI, eksekusi uji mutasi, serta penyusunan draft terstruktur [`docs/Praktikum/modul-09.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/Praktikum/modul-09.md).
- **Cara verifikasi:** Seluruh hasil diverifikasi langsung dengan menjalankan `npm run test:run` (22/22 uji Vitest lulus pada `produk_test`), `npm run test:unit` (25/25 unit test lulus), `npx tsc --noEmit` (0 galat), `npm run build` (0 galat), `npx --yes @redocly/cli lint docs/api/openapi.yaml` (valid), pengecekan `curl.exe -i` (`200` dan `503`), pengecekan jumlah baris `aegismed_db` sebelum dan sesudah pengujian, serta `git diff` untuk memastikan tidak ada sisa kode uji sementara.
