# Dokumentasi Tugas 3 — Kriptografi Kunci Publik & Pengelolaan Kunci (AegisMed AI)

Dokumen ini merangkum implementasi **Bagian A** dan **Bagian B** beserta tabel peran kunci, alur data, dan penunjuk berkas untuk keperluan pengumpulan serta demonstrasi pada tag `v0.3`.

---

## 1. Penunjuk Berkas Bagian A & Bagian B

| Komponen | Berkas | Keterangan |
|---|---|---|
| **Bagian A — Modul Tanda Tangan Digital** | [`src/crypto/diagnosisSignature.ts`](../src/crypto/diagnosisSignature.ts) | Penandatanganan & verifikasi Ed25519 dengan payload kanonis dan domain separation. |
| **Bagian A — Integrasi Alur Utama** | [`app/actions/patientActions.ts`](../app/actions/patientActions.ts) | `signDiagnosisAction` menandatangani diagnosis menggunakan kunci privat Ed25519 aktif. |
| **Bagian A — Endpoint Verifikasi** | [`app/api/v1/diagnoses/[id]/verify/route.ts`](../app/api/v1/diagnoses/%5Bid%5D/verify/route.ts) | `GET /api/v1/diagnoses/[id]/verify` memverifikasi tanda tangan digital dari database. |
| **Bagian A — Tampilan Status UI** | [`app/assessments/[id]/page.tsx`](../app/assessments/%5Bid%5D/page.tsx) | Menampilkan badge verifikasi kriptografis (`Verified Ed25519`, `Revoked key`, dll.). |
| **Bagian A — Pengujian (8 skenario)** | [`tests/crypto/diagnosis-signature.test.ts`](../tests/crypto/diagnosis-signature.test.ts) | 4 uji positif + 4 uji negatif (tampering data, tampered sig, wrong key, revoked/401). |
| **Bagian B — Pengelolaan Kunci** | [`src/crypto/keyManager.ts`](../src/crypto/keyManager.ts) | Pembangkitan, penyimpanan terbungkus AES-256-GCM, rotasi, dan pencabutan kunci. |
| **Bagian B — Fitur Brankas Ekspor Klinis** | [`src/crypto/clinicalVault.ts`](../src/crypto/clinicalVault.ts) | Enkripsi hibrida X25519 + HKDF-SHA256 + AES-256-GCM dengan AAD terikat `patientId`. |
| **Bagian B — Endpoint Manajemen Kunci** | [`app/api/v1/keys/route.ts`](../app/api/v1/keys/route.ts) | `GET/POST /api/v1/keys` (RBAC `dokter`/`admin`) untuk list, generate, rotate, revoke. |
| **Bagian B — Pengujian (6 skenario)** | [`tests/crypto/key-lifecycle-vault.test.ts`](../tests/crypto/key-lifecycle-vault.test.ts) | 4 uji positif + 2 uji negatif (key revocation, wrong wrapping key, tampering AAD, RBAC). |
| **Keputusan Desain & Alternatif** | [`KEPUTUSAN.md`](../KEPUTUSAN.md) | Perbandingan alternatif Bagian A & Bagian B serta alasan pemilihan. |
| **Catatan Penggunaan AI** | [`AI_LOG.md`](../AI_LOG.md) | Log penggunaan AI generatif, ringkasan perintah, dan cara verifikasi. |

---

## 2. Tabel Peran Kunci (Bagian A & Bagian B)

| Nama Kunci / Artefak | Algoritma / Format | Pemilik / Aktor | Penyimpanan | Peran & Batasan |
|---|---|---|---|---|
| **Key Wrapping Secret (`KEY_WRAPPING_SECRET` / `AEAD_SECRET_KEY`)** | 256-bit AES Key (64 hex) | Server / Admin Sistem | Environment variable (`.env`, di luar Git) | Membungkus (*wrap*) seluruh kunci privat di `ClinicalKeyManager` dengan AES-256-GCM. |
| **Physician Signing Private Key** | Ed25519 (PKCS#8 PEM, terbungkus) | Server atas nama `dokter` | `WrappedKeyEntry` (terenkripsi di memori/snapshot) | Menandatangani payload diagnosis kanonis saat `signDiagnosisAction`. Ditolak jika `rotated` atau `revoked`. |
| **Physician Verification Public Key** | Ed25519 (SPKI PEM) | Publik / Apoteker / Auditor | Metadata publik `PublicKeyMetadata` | Memverifikasi keaslian & integritas `DiagnosisRecord.digitalSignature` tanpa akses ke kunci privat. |
| **Recipient Export Keypair (Static)** | X25519 (SPKI / PKCS#8 PEM) | Penerima Ekspor Klinis (`dokter`/`admin`) | Publik di `PublicKeyMetadata`; privat terbungkus AES-256-GCM | Membentuk *shared secret* ECDH saat membuka ekspor klinis terenkripsi. |
| **Ephemeral Sender Keypair** | X25519 (sekali pakai per ekspor) | Pengirim Ekspor | Kunci publik dikirim di `SealedClinicalExport`; privat dibuang | Menjamin *forward secrecy* per dokumen ekspor klinis. |
| **Content Encryption Key (CEK)** | 256-bit (HKDF-SHA256) | Derivasi sementara di memori | Tidak disimpan | Mengenkripsi & mengautentikasi payload ekspor klinis via AES-256-GCM dengan AAD `patientId\|keyId\|purpose`. |

---

## 3. Alur Data

### Alur A — Penandatanganan & Verifikasi Diagnosis (Ed25519)
1. **Penandatanganan (`signDiagnosisAction`)**:
   - Server memvalidasi sesi (`peran === 'dokter'`) dan payload input melalui Zod (`signDiagnosisSchema`).
   - `signDiagnosisPayload` mengambil kunci Ed25519 berstatus `active` dari `ClinicalKeyManager` dan membuka kunci privat sementara di memori dengan `KEY_WRAPPING_SECRET`.
   - Payload kanonis (`version`, `keyId`, `diagnosisId`, `patientId`, `recordedAt`, `signedAt`, `diseaseName`, `icdCode`, `matchPercentage`, `isRareDisease`, `prescribedDrug`) diserialisasi dengan *domain separator* `aegismed-diagnosis-signature:v1\0` lalu ditandatangani dengan `crypto.sign(null, message, privateKeyPem)`.
   - Hasil berformat `ed25519:v1:<keyId>:<signedAt>:<base64urlSignature>` disimpan ke kolom `DiagnosisRecord.digitalSignature`.
2. **Verifikasi (`verifyDiagnosisSignature` / `/assessments/[id]` / `GET /api/v1/diagnoses/[id]/verify`)**:
   - Server/verifikator mem-parsing `keyId` dan `signedAt` dari `digitalSignature`.
   - Mencari `publicKeyPem` dan `status` dari `keyId`. Jika status `revoked`, verifikasi langsung gagal (`KEY_REVOKED`).
   - Merekonstruksi payload kanonis dari data `DiagnosisRecord` dan menjalankan `crypto.verify(null, message, publicKeyPem, sigBytes)`. Perubahan 1 karakter pada data maupun tanda tangan menghasilkan `SIGNATURE_MISMATCH`.

### Alur B — Siklus Hidup Kunci & Ekspor Klinis Terenkripsi
1. **Pembangkitan & Penyimpanan**: `ClinicalKeyManager.generateKey()` membangkitkan pasangan kunci asimetris, membungkus kunci privatnya dengan `encryptAEAD`, dan hanya mengekspos `PublicKeyMetadata`.
2. **Rotasi & Pencabutan**: `rotateKey()` mengubah kunci aktif lama menjadi `rotated` (hanya bisa verifikasi/dekripsi historis) dan membuat kunci `active` baru. `revokeKey()` mengubah status menjadi `revoked` sehingga seluruh operasi baru maupun verifikasi/dekripsi ditolak (*fail-closed*).
3. **Ekspor Terenkripsi (`sealClinicalExport` -> `openClinicalExport`)**: Pengirim membangkitkan kunci efemeral X25519, melakukan ECDH dengan kunci publik X25519 penerima yang `active`, menurunkan CEK 256-bit via HKDF-SHA256, dan mengenkripsi ringkasan klinis dengan AES-256-GCM + AAD (`patientId`, `recipientKeyId`, `purpose`).
