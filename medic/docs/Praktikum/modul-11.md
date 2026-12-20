# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

**Nama/NIM :** Paulus Roberto Apolos Siagian / 105224020  
**Repositori :** https://github.com/pauluss-arch/Projek_AegisMedAI_PaulusSiagian  
**Produk :** AegisMed AI — Clinical Decision Support System (CDSS)  
**Rujukan :** [Modul 11 — Laboratorium Keamanan Aplikasi Web](https://elearning.universitaspertamina.ac.id/mod/resource/view.php?id=176534)

---

## 1. Pernyataan Batas Etis dan Lingkungan Uji

- **Batas Etis:** Seluruh pengujian keamanan dilakukan secara terbatas pada lingkungan pengembangan lokal (*localhost*) milik sendiri dengan data sintetis. Tidak ada pemindaian terhadap layanan pihak ketiga, tidak ada data pasien nyata, dan tidak ada kredensial produksi yang digunakan atau disimpan di repositori.
- **Target Uji:** `http://localhost:3000`
- **Versi Paket Inti** (diverifikasi melalui `npm ls next better-auth`):
  - `next@16.4.2`
  - `better-auth@1.7.30`
- **Akun Sintetis yang Dipakai:**
  - **Ani** (peran `PENGGUNA`, pemilik item uji `cmxoh396x00002gv3dcy7a2c0`, cookie sesi uji lokal di `.lab/ani.txt`)
  - **Budi** (peran `PENGGUNA`, penguji akses lintas pemilik / IDOR, cookie sesi uji lokal di `.lab/budi.txt`)
  - **Admin** (peran `ADMIN`, `admin@contoh.test`, cookie sesi uji lokal di `.lab/admin.txt`)

---

## 2. Matriks Akses dan Uji Akses Tidak Sah

### 2.1 Matriks Akses (Diperbarui dari Modul 10)

Didefinisikan pada [`lib/otorisasi.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/lib/otorisasi.ts) dan didokumentasikan pada [`docs/keamanan.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/keamanan.md) dengan prinsip **deny-by-default**:

| Izin (`resource:aksi`) | Tamu (tanpa sesi) | `PENGGUNA` | `ADMIN` | Aturan Kepemilikan (`pemilikId`) | Kode Penolakan |
|---|---|---|---|---|---|
| `item:buat` | Ditolak | Diizinkan | Diizinkan | `pemilikId` selalu diisi dari `p.id` sesi server | `401` (tanpa sesi) / `403` (tanpa izin) |
| `item:kelola-semua` | Ditolak | Ditolak (hanya milik sendiri: `{ pemilikId: p.id }`) | Diizinkan (`{}`) | `PENGGUNA` dibatasi `cakupanItem(p) = { pemilikId: p.id }` pada `GET`, `PATCH`, dan `DELETE` | `401` (tanpa sesi) / `404` (milik orang lain, anti-IDOR) |
| `pengguna:lihat` | Ditolak | Ditolak | Diizinkan | Tidak berlaku (daftar pengguna DTO minimal) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |
| `pengguna:ubah-peran` | Ditolak | Ditolak | Diizinkan | Tidak dapat diisi dari payload pendaftaran (`input: false`) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |

### 2.2 Hasil Uji `PATCH` Budi terhadap Item Ani (`cmxoh396x00002gv3dcy7a2c0`)

- **Sebelum Perbaikan (`200 OK`)** — [`docs/bukti/a01-sebelum.txt`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/bukti/a01-sebelum.txt):

```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
Date: Tue, 15 Dec 2026 09:03:27 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"data":{"id":"cmxoh396x00002gv3dcy7a2c0","judul":"Judul Diubah Oleh Budi (IDOR)","deskripsi":"Item klinis milik Ani dengan status aktif bernilai true.","aktif":true,"kategori":"Clinical","dibuatOleh":"Ani","catatan":null,"pemilikId":"7koV3QCKhywCWiBrGU1LRWPNuNuIKqCC","createdAt":"2026-12-15T09:02:00.777Z","updatedAt":"2026-12-15T09:03:27.501Z"}}
```

- **Sesudah Perbaikan (`404 Not Found`)** — [`docs/bukti/a01-sesudah.txt`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/bukti/a01-sesudah.txt):

```http
HTTP/1.1 404 Not Found
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Tue, 15 Dec 2026 09:07:43 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Not Found","status":404,"detail":"Item tidak ditemukan."}
```

Perbaikan pada [`app/api/v1/items/[id]/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/items/[id]/route.ts#L90-L107) menerapkan pembatasan kepemilikan `const cakupan = p.peran === 'ADMIN' ? {} : { pemilikId: p.id };` langsung di klausa `where` pada `db.catalogItem.updateMany(...)`. Jika `hasil.count === 0`, kejadian dicatat melalui `catatKejadian('akses_ditolak', ...)` dan server mengembalikan `404 Not Found` agar tidak membocorkan keberadaan ID item milik pengguna lain.

### 2.3 Keluaran `npx vitest run` untuk `item-idor.test.ts`

Pengujian otomatis pada [`tests/api/item-idor.test.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/tests/api/item-idor.test.ts) memverifikasi 3 skenario `PATCH /api/v1/items/[id]`: tanpa sesi (`401`), `PENGGUNA` Budi mengubah item Ani (`404` + verifikasi filter `pemilikId` + log `console.warn`), dan `ADMIN` mengubah item Ani (`200`).

```text
> npx vitest run tests/api/item-idor.test.ts

 RUN  v5.1.2 D:/nyoba coding/Pemograman web/projek/medic

 ✓ tests/api/item-idor.test.ts (3 tests) 41ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  13:52:52
   Duration  2.26s (import 86%, transform 9%, tests 3%, worker 1%)
```

---

## 3. Analisis dan Mitigasi Injection (A05)

### 3.1 SQL Injection (`GET /api/v1/items`)

- **Celah Sebelum Perbaikan:** Penggabungan string query SQL mentah (*string concatenation* pada parameter pencarian `q`) memungkinkan payload injeksi memanipulasi kondisi `WHERE` sehingga baris yang seharusnya tersembunyi (`aktif: false`) ikut dikembalikan.
- **Payload Uji:** Payload injeksi boolean pada parameter query `q` (mis. `' OR '1'='1`).
- **Bukti Sebelum Perbaikan** — [`docs/bukti/a05-sqlsebelum.txt`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/bukti/a05-sqlsebelum.txt) (mengembalikan item dengan `aktif: false`):

```json
[{"id":"cmxoh397200012gv37ftogz6a","judul":"Protokol Arsip Nonaktif Ani","deskripsi":"Item klinis milik Ani dengan status aktif bernilai false.","aktif":false,"kategori":"Archive","dibuatOleh":"Ani","pemilikId":"7koV3QCKhywCWiBrGU1LRWPNuNuIKqCC"},{"id":"cmxoh396x00002gv3dcy7a2c0","judul":"Protokol Triase Aktif Ani","deskripsi":"Item klinis milik Ani dengan status aktif bernilai true.","aktif":true,"kategori":"Clinical","dibuatOleh":"Ani","pemilikId":"7koV3QCKhywCWiBrGU1LRWPNuNuIKqCC"}]
```

- **Kode Perbaikan** — [`app/api/v1/items/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/items/route.ts#L6-L20) dan [`lib/dal/item.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/lib/dal/item.ts#L5-L30):

```ts
// app/api/v1/items/route.ts
const SkemaCari = z.object({
  q: z.string().trim().max(50).optional().default(''),
});

// lib/dal/item.ts
export async function cariItemPublik(q: string) {
  return db.catalogItem.findMany({
    where: {
      aktif: true,
      ...(q
        ? {
            judul: {
              contains: q,
              mode: 'insensitive',
            },
          }
        : {}),
    },
    select: {
      id: true,
      judul: true,
      deskripsi: true,
      aktif: true,
      kategori: true,
      dibuatOleh: true,
      pemilikId: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}
```

- **Bukti Sesudah Perbaikan** — [`docs/bukti/a05-sql-sesudah.txt`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/bukti/a05-sql-sesudah.txt):

```json
[]
```

Parameter `q` divalidasi panjangnya dengan Zod (`max(50)`) dan diteruskan melalui *parameterized query* Prisma ORM (`contains: q`), sehingga input diperlakukan murni sebagai nilai literal, bukan sintaks SQL.

### 3.2 Cross-Site Scripting / XSS (`app/catalog/[id]/page.tsx`)

- **Sebelum Perbaikan** — [`docs/bukti/a05-xss-sebelum.txt`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/bukti/a05-xss-sebelum.txt):  
  Deskripsi item dirender menggunakan `dangerouslySetInnerHTML`, sehingga payload `<img src="x" onerror="alert('XSS')">` dieksekusi sebagai DOM HTML dan memicu dialog `alert('XSS')`:

```text
t-slate-200\",\"dangerouslySetInnerHTML\":{\"__html\":\"\u003cimg src=\\\"x\\\" onerror=\\\"alert('XSS')\\\"\u003e\"}},\"$99\",\"$ed\",1]},\"$99\",\"$ec\",1]]},\"$99\",\"$e5\",1]\n"])</script><div hidden id="S:1"><main c
```

- **Sesudah Perbaikan** — [`app/catalog/[id]/page.tsx`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/catalog/%5Bid%5D/page.tsx#L36-L38) & [`docs/bukti/a05-xss-sesudah.txt`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/bukti/a05-xss-sesudah.txt):  
  Rendering diubah menjadi ekspresi JSX biasa `<p className="text-sm leading-6 text-slate-200">{item.deskripsi}</p>` sehingga React melakukan *auto-escaping* dan payload ditampilkan sebagai teks literal (`children`):

```text
e\":\"text-sm leading-6 text-slate-200\",\"children\":\"\u003cimg src=\\\"x\\\" onerror=\\\"alert('XSS')\\\"\u003e\"},\"$99\",\"$ed\",1]},\"$99\",\"$ec\",1]]},\"$99\",\"$e5\",1]\n"])</script><div hidden id="S:1"><main cl
```

- **Tangkapan Layar Dialog dan Tampilan Teks Setelah Perbaikan:**
  - *Tangkapan layar dialog XSS (sebelum):* `[Belum dilampirkan — ambil tangkapan layar dialog alert('XSS') di browser dan simpan ke docs/bukti/]`
  - *Tangkapan layar tampilan teks (sesudah):* `[Belum dilampirkan — ambil tangkapan layar tampilan literal <img src="x" onerror="alert('XSS')"> di /catalog/[id] dan simpan ke docs/bukti/]`

---

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

### 4.1 Security Headers (`cek-header.mjs`) dan Content-Security-Policy (CSP)

- **Status di Repositori Saat Ini:** Berkas `cek-header.mjs` dan konfigurasi `headers()` pada [`next.config.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/next.config.ts) belum ditambahkan ke repositori.
- **Keluaran `cek-header.mjs` Sebelum:** `[Belum dijalankan — buat dan jalankan cek-header.mjs terhadap http://localhost:3000]`
- **Keluaran `cek-header.mjs` Sesudah:** `[Belum dijalankan — tambahkan security headers pada next.config.ts lalu jalankan ulang cek-header.mjs]`
- **Rancangan Isi CSP dan Alasannya:**
  - `default-src 'self'` — membatasi sumber daya bawaan hanya dari origin aplikasi sendiri.
  - `script-src 'self' 'unsafe-inline'` (atau berbasis *nonce*) — diperlukan agar skrip Next.js App Router tetap berjalan sambil memblokir skrip dari domain eksternal.
  - `style-src 'self' 'unsafe-inline'` — mendukung CSS Tailwind dan gaya inline komponen UI.
  - `img-src 'self' data: blob:` — membatasi pemuatan gambar dari origin sendiri serta data URI lokal.
  - `frame-ancestors 'none'` — mencegah *clickjacking* dengan melarang halaman disematkan dalam `<iframe>`.
  - Header pendukung lainnya: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Permissions-Policy`.

### 4.2 Pemeriksaan Secrets dan `npm audit`

- **Pemeriksaan Secrets:**
  - Berkas `.env`, `.env.local`, dan `.env.test` dikecualikan dari pelacakan Git melalui [`.gitignore`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/.gitignore) (hanya `.env.example` tanpa nilai rahasia yang dilacak).
  - Pemindaian secret tambahan (*secret scanning*): `[Belum dijalankan — dokumentasikan hasil pemeriksaan gitleaks/git-secrets atau grep pola token/kunci]`
- **Keluaran `npm audit` Sebelum dan Sesudah & Triase Temuan:**
  - *Sebelum:* `[Belum dijalankan di lingkungan dengan akses jaringan ke registry npm]`
  - *Sesudah:* `[Belum dijalankan setelah pembaruan dependensi]`
  - *Triase temuan:* `[Catat paket terdampak, tingkat keparahan, keterjangkauan di runtime produksi vs devDependencies, dan keputusan mitigasi]`

---

## 5. Autentikasi dan Log (A07, A09)

### 5.1 Kode Status Delapan Percobaan Login (Rate Limiting)

- **Status di Repositori Saat Ini:** Mekanisme *rate limiting* percobaan login pada [`app/(auth)/actions.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/(auth)/actions.ts) atau [`lib/auth.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/lib/auth.ts) belum diimplementasikan.
- **Hasil 8 Percobaan Login Sebelum:** `[Belum dijalankan — catat kode status percobaan ke-1 s.d. ke-8 sebelum pembatasan laju aktif]`
- **Hasil 8 Percobaan Login Sesudah:** `[Belum dijalankan — catat kode status percobaan ke-1 s.d. ke-8 setelah pembatasan laju aktif, mis. 401 lalu 429 Too Many Requests]`

### 5.2 Contoh Baris Log `login_gagal` dan `akses_ditolak`

Utilitas pencatatan terstruktur telah tersedia pada [`lib/audit.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/lib/audit.ts) (`catatKejadian`).

- **Contoh Baris Log `akses_ditolak` (Sudah Terimplementasi di [`app/api/v1/items/[id]/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/items/%5Bid%5D/route.ts#L101-L105)):**

```json
{"waktu":"2026-12-20T06:52:52.100Z","kejadian":"akses_ditolak","userId":"u-budi","itemId":"cmxoh396x00002gv3dcy7a2c0","rute":"PATCH /api/v1/items/[id]"}
```

- **Contoh Baris Log `login_gagal`:** `[Belum terimplementasi di app/(auth)/actions.ts / lib/auth.ts — tambahkan pemanggilan catatKejadian('login_gagal', ...) saat kredensial ditolak]`
- **Data yang Sengaja Tidak Dicatat:**
  - Kata sandi (*plaintext* maupun *hash*), token sesi (`better-auth.session_token`), header `Cookie` / `Authorization`, kunci enkripsi, serta data klinis/PII pasien tidak pernah dimasukkan ke objek `detail` pada `catatKejadian()`.

---

## 6. Ringkasan Risiko

Ringkasan risiko mengacu pada matriks akses di [`docs/keamanan.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/keamanan.md) (catatan: tabel ringkasan 5 kategori risiko pada `docs/keamanan.md` perlu ditambahkan agar tautan langsung ke tabel terpenuhi):

| Kategori OWASP | Risiko | Status Mitigasi | Rujukan |
|---|---|---|---|
| **A01 — Broken Access Control** | IDOR pada `PATCH/DELETE /api/v1/items/[id]` & akses endpoint admin | **Ditutup** (`cakupanItem(p)` + `boleh(p, ...)` + `item-idor.test.ts`) | [`docs/keamanan.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/keamanan.md) |
| **A02 — Security Misconfiguration** | Ketiadaan security headers / CSP pada `next.config.ts` | **Belum ditutup** (belum ada konfigurasi `headers()` & `cek-header.mjs`) | [`next.config.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/next.config.ts) |
| **A03 — Software Supply Chain Failures** | Kerentanan dependensi npm belum diaudit & ditriase | **Belum ditutup** (menunggu eksekusi & triase `npm audit`) | [`package.json`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/package.json) |
| **A05 — Injection** | SQL Injection pada pencarian item & Stored XSS pada detail katalog | **Ditutup** (Prisma ORM + Zod `SkemaCari` + JSX auto-escaping) | [`lib/dal/item.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/lib/dal/item.ts) |
| **A07 & A09 — Auth & Logging Failures** | *Brute-force* login tanpa *rate limit* & belum ada log `login_gagal` | **Sebagian** (`akses_ditolak` aktif; `login_gagal` & *rate limit* belum) | [`lib/audit.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/lib/audit.ts) |

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity (asisten pengkodean berbasis AI).
- **Perintah Utama:**
  - `npx vitest run tests/api/item-idor.test.ts` — memverifikasi 3 skenario uji otomatis mitigasi IDOR pada `PATCH /api/v1/items/[id]`.
  - `npm ls next better-auth` — memverifikasi versi terpasang `next@16.4.2` dan `better-auth@1.7.30`.
- **Bagian yang Digunakan:** Menyusun dokumen teknis [`docs/Praktikum/modul-11.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/Praktikum/modul-11.md) berdasarkan berkas bukti (`docs/bukti/*`), implementasi kode sumber (`lib/otorisasi.ts`, `lib/dal/item.ts`, `lib/audit.ts`, `app/api/v1/items/[id]/route.ts`, `app/catalog/[id]/page.tsx`), dan hasil eksekusi perintah yang diverifikasi langsung.
- **Cara Memverifikasi:** Memeriksa kecocokan isi dokumen terhadap keluaran aktual `npx vitest run tests/api/item-idor.test.ts`, `npm ls next better-auth`, serta berkas di `docs/bukti/` dan kode sumber terkait, dan memastikan bagian yang belum dikerjakan tidak diisi dengan hasil fiktif.
