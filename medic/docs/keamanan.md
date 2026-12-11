# Dokumentasi Keamanan & Matriks Akses — AegisMed AI

## Matriks Akses (`lib/otorisasi.ts`)

Aplikasi menerapkan prinsip **deny-by-default**: setiap izin hanya diberikan kepada peran yang terdaftar secara eksplisit pada matriks `IZIN`.

| Izin (`resource:aksi`) | Tamu (tanpa sesi) | `PENGGUNA` | `ADMIN` | Aturan Kepemilikan (`pemilikId`) | Kode Penolakan |
|---|---|---|---|---|---|
| `item:buat` | Ditolak | Diizinkan | Diizinkan | `pemilikId` selalu diisi dari `p.id` sesi server | `401` (tanpa sesi) / `403` (tanpa izin) |
| `item:kelola-semua` | Ditolak | Ditolak (hanya milik sendiri: `{ pemilikId: p.id }`) | Diizinkan (`{}`) | `PENGGUNA` dibatasi `cakupanItem(p) = { pemilikId: p.id }` | `401` (tanpa sesi) / `404` (milik orang lain, anti-IDOR) |
| `pengguna:lihat` | Ditolak | Ditolak | Diizinkan | Tidak berlaku (akses daftar seluruh pengguna DTO minimal) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |
| `pengguna:ubah-peran` | Ditolak | Ditolak | Diizinkan | Tidak dapat diisi dari payload pendaftaran (`input: false`) | `401` (tanpa sesi) / `403` (bukan `ADMIN`) |
