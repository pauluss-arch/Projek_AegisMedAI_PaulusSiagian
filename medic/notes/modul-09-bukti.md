# Bukti Modul 9 — Checkpoint 1

## GET /api/v1/cuaca — CUACA_API_URL normal

```http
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

## GET /api/v1/cuaca — CUACA_API_URL .invalid

```http
HTTP/1.1 503 Service Unavailable
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 10 Dec 2026 07:50:49 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}
```

Log server: `cuaca: gagal TypeError`

## GET /api/v1/cuaca — URL normal setelah pemulihan

```http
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

# Bukti Modul 9 — Checkpoint 4

## Keluaran `npm run test:run` (Vitest pada `produk_test`)

```text
 RUN  v5.1.2 D:/nyoba coding/Pemograman web/projek/medic

 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 200 mengembalikan daftar berisi satu pasien beserta metadata paginasi 389ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (limit melebihi maksimum 50) 16ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (page bernilai 0) 13ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (ageMin lebih besar dari ageMax) 12ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (gender di luar enum) 13ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > GET 400 untuk query tidak valid (medicalRecordNum tidak sesuai pola) 11ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 201 membuat pasien baru, mengembalikan header Location, dan memanggil revalidateTag 27ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 400 untuk kasus galat (JSON rusak) tanpa memanggil revalidateTag 11ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (field wajib kosong (name dan diseaseNam…) tanpa memanggil revalidateTag 11ms
 ✓ tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (nilai enum gender di luar pilihan) tanpa memanggil revalidateTag 11ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > GET 200 mengembalikan detail pasien berdasarkan id 374ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > GET 404 saat UUID valid tidak ditemukan 18ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > PATCH 200 memperbarui eGFR dan hasPenicillinAlg serta memanggil revalidateTag 27ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > PATCH 422 saat data perubahan tidak valid (eGFR di luar batas 5..150) 14ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > DELETE 204 menghapus pasien lalu GET berikutnya mengembalikan 404 20ms
 ✓ tests/api/patients-id.test.ts > API /api/v1/patients/[id] > DELETE 404 saat UUID valid tidak ditemukan 23ms

 Test Files  2 passed (2)
      Tests  16 passed (16)
   Start at  15:42:02
   Duration  4.06s
```

## Verifikasi Isolasi Basis Data Pengembangan (`aegismed_db`)

- Sebelum pengujian: `{ db: 'aegismed_db', patient: 1, diagnosis: 1, catalog: 3 }`
- Sesudah pengujian: `{ db: 'aegismed_db', patient: 1, diagnosis: 1, catalog: 3 }`

# Bukti Modul 9 — Bagian 5 (Uji Mutasi & Suite Lengkap)

## Uji Mutasi (`POST /api/v1/patients` validasi 422 diubah sementara ke 400)

```text
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (field wajib kosong (name dan diseaseNam…) tanpa memanggil revalidateTag
 FAIL  tests/api/patients.test.ts > API /api/v1/patients > POST 422 untuk kasus galat (nilai enum gender di luar pilihan) tanpa memanggil revalidateTag
AssertionError: expected 400 to be 422 // Object.is equality

- Expected
+ Received

- 422
+ 400

 ❯ tests/api/patients.test.ts:172:26
    170|       const body = await res.json();
    171|
    172|       expect(res.status).toBe(expectedStatus);
       |                          ^
    173|       expect(res.headers.get('content-type')).toContain('application/p…
    174|       expect(body).toMatchObject({

 Test Files  1 failed | 3 passed (4)
      Tests  2 failed | 20 passed (22)
   Start at  15:44:25
   Duration  6.51s
```

## Hasil Akhir `npm run test:run` Setelah Mutasi Dikembalikan (22 Uji Lulus)

- `tests/api/patients.test.ts`: 10 passed
- `tests/api/patients-id.test.ts`: 6 passed
- `tests/eksternal/cuaca.test.ts`: 4 passed
- `tests/api/cuaca.test.ts`: 2 passed
- Total: `Test Files  4 passed (4)`, `Tests  22 passed (22)`, `Duration  5.75s`
