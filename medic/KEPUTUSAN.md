# KEPUTUSAN.md — Keputusan Desain Kriptografi AegisMed AI (Tugas 3)

Dokumen ini mencatat keputusan arsitektur kriptografi untuk **Bagian A (Integrasi Kunci Publik pada Alur Utama)** dan **Bagian B (Fitur Kriptografi & Pengelolaan Kunci)** pada produk **AegisMed AI (Clinical Decision Support System)**, beserta perbandingan alternatif dan alasan pemilihannya. Seluruh mekanisme menggunakan primitif standar `node:crypto` (tidak menciptakan algoritma baru).

---

## 1. Bagian A — Mekanisme Kunci Publik pada Alur Utama (`signDiagnosisAction`)

### Kebutuhan Produk
Pada alur utama asesmen klinis (`app/actions/patientActions.ts`), dokter menandatangani hasil diagnosis dan terapi (`DiagnosisRecord.digitalSignature`). Implementasi sebelumnya (`demo-hmac-sha256:v1:...`) hanya memakai HMAC simetris berbasis `SESSION_SECRET`, sehingga:
1. Tidak memiliki sifat *non-repudiation* (siapa pun yang memegang `SESSION_SECRET` dapat membuat penanda yang sama).
2. Pihak verifikator (apoteker, pasien, atau auditor di `/assessments/[id]` dan `GET /api/v1/diagnoses/[id]/verify`) tidak dapat memverifikasi keaslian diagnosis secara publik tanpa diberi akses ke rahasia simetris server.

### Perbandingan Alternatif (Bagian A)

| Kriteria | Alternatif 1: **Ed25519** *(Dipilih)* | Alternatif 2: ECDSA P-256 (SHA-256) | Alternatif 3: RSA-2048 PSS |
|---|---|---|---|
| **Ukuran Kunci & Tanda Tangan** | Kunci publik 32 byte, tanda tangan 64 byte (ringkas di kolom DB `digitalSignature`). | Kunci publik 65 byte, tanda tangan ~70–72 byte (DER). | Kunci publik 256 byte, tanda tangan 256 byte (lebih besar 4×). |
| **Determinisme & Keamanan Nonce** | Deterministik secara desain (RFC 8032), bebas risiko kebocoran kunci akibat RNG nonce lemah. | Bergantung pada RNG untuk parameter `k` per tanda tangan (kecuali RFC 6979). | Memerlukan padding PSS & salt acak. |
| **Performa & Dukungan Native** | Sangat cepat untuk sign & verify; didukung penuh di Node.js `node:crypto`. | Cepat; didukung Node.js & WebCrypto. | Verifikasi cepat, tetapi pembangkitan kunci & signing jauh lebih lambat. |
| **Kesesuaian Alur CDSS** | Ideal untuk verifikasi cepat per record diagnosis dengan overhead storage minimal. | Baik, namun serialisasi DER lebih kompleks. | Terlalu besar untuk disimpan inline pada setiap baris `DiagnosisRecord`. |

### Keputusan
Dipilih **Ed25519 (`ed25519:v1:<keyId>:<signedAt>:<base64urlSignature>`)** dengan serialisasi payload JSON kanonis dan *domain separation* (`aegismed-diagnosis-signature:v1\0`) pada [`src/crypto/diagnosisSignature.ts`](src/crypto/diagnosisSignature.ts). Tanda tangan lama `demo-hmac-sha256:` secara eksplisit ditolak saat verifikasi publik (`LEGACY_DEMO_SIGNATURE`) dengan prinsip *fail-closed*.

---

## 2. Bagian B — Fitur Kriptografi & Pengelolaan Kunci (`ClinicalKeyManager` & `clinicalVault`)

### Kebutuhan Produk
Pengguna produk (dokter dan admin klinis) membutuhkan cara aman untuk **mengekspor/membagikan ringkasan catatan klinis sensitif** (misalnya ke apotek atau rujukan) serta **mengelola siklus hidup kunci** (pembangkitan, penyimpanan aman, rotasi berkala, dan pencabutan saat perangkat hilang/kompromi) tanpa menyimpan kunci privat di repositori.

### Perbandingan Alternatif (Bagian B)

| Kriteria | Alternatif 1: **Enkripsi Hibrida (X25519 + HKDF-SHA256 + AES-256-GCM) & Keyring Terbungkus dengan Rotasi/Pencabutan** *(Dipilih)* | Alternatif 2: Kunci Simetris Statis AES-256-GCM (`AEAD_SECRET_KEY` tunggal) | Alternatif 3: Cloud KMS / HSM Eksternal (AWS KMS / GCP KMS) |
|---|---|---|---|
| **Siklus Hidup Kunci** | Lengkap: pembangkitan CSPRNG, penyimpanan terbungkus (*key-wrapping* AES-256-GCM), rotasi (`rotated`), dan pencabutan (`revoked`). | Tidak ada rotasi terstruktur atau pencabutan per `keyId`; kompromi 1 kunci membuka semua data. | Lengkap secara infrastruktur, namun butuh kredensial cloud & biaya eksternal. |
| **Kerahasiaan & Integritas Ekspor** | *Forward secrecy* per ekspor melalui pasangan kunci efemeral X25519 + HKDF-SHA256 + GCM 128-bit authTag + AAD (`patientId\|keyId\|purpose`). | Hanya enkripsi simetris; pengirim & penerima berbagi kunci rahasia yang sama. | Bergantung pada panggilan jaringan ke API cloud setiap enkripsi/dekripsi. |
| **Ketergantungan & Pengujian Lokal** | 100% berjalan lokal dengan `node:crypto`, dapat diaudit penuh dan diuji deterministik di Vitest. | Sederhana, tetapi tidak memenuhi kebutuhan manajemen kunci & pembagian asimetris. | Sulit direplikasi di lingkungan pengembangan lokal tanpa emulator/kredensial. |

### Keputusan & Pengelolaan Kunci
Dipilih **Alternatif 1**:
1. **Pembangkitan (`generateKey`)**: Menggunakan `generateKeyPairSync('ed25519' | 'x25519')` dan CSPRNG `randomBytes` pada [`src/crypto/keyManager.ts`](src/crypto/keyManager.ts).
2. **Penyimpanan (`WrappedKeyEntry`)**: Kunci privat tidak pernah disimpan plaintext; seluruh kunci privat dibungkus (*key-wrapping*) menggunakan AES-256-GCM (`src/crypto/aeadCrypto.ts`) dengan *wrapping key* dari environment (`KEY_WRAPPING_SECRET` atau `AEAD_SECRET_KEY`) dan AAD terikat pada `keyId` & `algorithm`.
3. **Rotasi (`rotateKey`)**: Mengubah status kunci aktif lama menjadi `rotated` (masih dapat memverifikasi tanda tangan atau membuka ekspor historis, tetapi ditolak untuk operasi baru) dan menerbitkan kunci `active` baru.
4. **Pencabutan (`revokeKey`)**: Mengubah status kunci menjadi `revoked` beserta alasan dan timestamp; kunci `revoked` ditolak (*fail-closed*) baik untuk penandatanganan/enkripsi baru maupun verifikasi/dekripsi (`KEY_REVOKED`).
5. **Fitur Ekspor Klinis (`sealClinicalExport` / `openClinicalExport`)**: Mengimplementasikan enkripsi hibrida X25519 + HKDF-SHA256 + AES-256-GCM pada [`src/crypto/clinicalVault.ts`](src/crypto/clinicalVault.ts).

---

## Catatan Keamanan & Keterkaitan Dokumen
- Keputusan primitif AEAD AES-256-GCM sebelumnya terdokumentasi di [`security/KEPUTUSAN.md`](security/KEPUTUSAN.md).
- Tidak ada kunci privat, token, password, atau data pasien nyata yang disimpan di repositori; seluruh pengujian menggunakan data sintetis dan kunci uji yang dibangkitkan saat runtime/test.
