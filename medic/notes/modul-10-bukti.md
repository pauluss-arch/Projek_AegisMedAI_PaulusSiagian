# Bukti Pengujian Otorisasi — Praktikum Modul 10

## Pengujian `GET http://localhost:3000/api/v1/pengguna` (`curl -i`)

### 1. Tanpa Cookie (Harus 401)
```http
HTTP/1.1 401 Unauthorized
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Fri, 11 Dec 2026 09:20:18 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Autentikasi diperlukan."}
```

### 2. Cookie Sesi `PENGGUNA` (`a@contoh.test`, Harus 403)
```http
HTTP/1.1 403 Forbidden
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Fri, 11 Dec 2026 09:20:18 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Forbidden","status":403,"detail":"Hanya ADMIN yang berhak melihat daftar pengguna."}
```

### 3. Cookie Sesi `ADMIN` (`admin@contoh.test`, Harus 200)
```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
Date: Fri, 11 Dec 2026 09:20:18 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"data":[{"id":"bfMzU5dTVZMXXy7hBXjoNK3Z25j5biIk","name":"Pengguna A","email":"a@contoh.test","role":"PENGGUNA"},{"id":"VuVlvACkxJdTFkcZkHI8QhNPZdvofcjp","name":"Pengguna B","email":"b@contoh.test","role":"PENGGUNA"},{"id":"XLnvxjPHmLEtqjXknqEidWR9Cz2VO6GS","name":"Admin Uji","email":"admin@contoh.test","role":"ADMIN"},{"id":"ie9Q6GhSA5KSCDE6DOnOwqVYVse1DVkh","name":"Penguji Injeksi","email":"injeksi@contoh.test","role":"PENGGUNA"}]}
```

## Bukti Uji Regresi IDOR (`cakupanItem` sementara mengembalikan `{}`)

Saat `cakupanItem` di `lib/otorisasi.ts` diubah sementara menjadi `return {}`, kedua uji IDOR langsung gagal sesuai ekspektasi:

```text
FAIL  tests/aksi/hapus-item.test.ts > Server Action hapusItem > pengguna lain B (IDOR) mendapat Item tidak ditemukan dan item tetap ada
AssertionError: expected undefined to be 'Item tidak ditemukan.' // Object.is equality

FAIL  tests/api/aksesitem.test.ts > Matriks Akses API Item dan Pengguna > DELETE /api/v1/items/[id] > pengguna lain B / IDOR (404)
AssertionError: expected 204 to be 404 // Object.is equality

Test Files  2 failed | 4 passed (6)
     Tests  2 failed | 30 passed (32)
```
