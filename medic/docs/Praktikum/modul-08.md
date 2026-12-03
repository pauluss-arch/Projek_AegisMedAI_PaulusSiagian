# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

**Nama/NIM :** Paulus Roberto Apolos Siagian / 105224020  
**Repositori :** https://github.com/pauluss-arch/Projek_AegisMedAI_PaulusSiagian  
**Produk :** AegisMed AI — Clinical Decision Support System (CDSS)  
**Lingkungan :** Next.js 16.4.2 (App Router), Zod 4.6.7, Prisma ORM 7.10.1, PostgreSQL 17.11

---

## 1. Daftar Endpoint

API v1 mengelola sumber daya rekam medis pasien sintetis dan riwayat diagnosisnya di bawah prefiks `/api/v1`.

> **Catatan pemetaan kebutuhan:** Berkas `docs/kebutuhan.md` belum tersedia di repositori ini. Oleh karena itu, kolom **Kebutuhan** di bawah dipetakan ke ID operasi RBAC pada [`security/rbacUsers.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/security/rbacUsers.ts) (`MATRIKS_AKSES`), `operationId` pada [`docs/api/openapi.yaml`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/api/openapi.yaml), serta Fitur Utama #6 (*Audit History Log & PostgreSQL Persistence*) pada [`README.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/README.md).

| No | Metode | Path | Kebutuhan (Operasi / `operationId`) | Kode Status yang Mungkin |
|:---:|:---:|---|---|---|
| 1 | `GET` | `/api/v1/patients` | `VIEW_ALL_EHR` / `listPatients` (daftar & filter paginasi pasien) | `200`, `400`, `500` |
| 2 | `POST` | `/api/v1/patients` | `CREATE_PATIENT_RECORD` / `createPatient` (buat pasien + diagnosis awal) | `201`, `400`, `401`, `403`, `409`, `422`, `500` |
| 3 | `GET` | `/api/v1/patients/[id]` | `VIEW_OWN_EHR` / `VIEW_ALL_EHR` / `getPatient` (detail pasien & diagnosis) | `200`, `401`, `403`, `404`, `422`, `500` |
| 4 | `PATCH` | `/api/v1/patients/[id]` | `UPDATE_PATIENT_SAFETY` / `updatePatient` (perbarui `eGFR` & alergi penisilin) | `200`, `400`, `401`, `403`, `404`, `422`, `500` |
| 5 | `DELETE` | `/api/v1/patients/[id]` | `DELETE_PATIENT_RECORD` / `deletePatient` (hapus rekam medis pasien) | `204`, `401`, `403`, `404`, `409`, `422`, `500` |
| 6 | `GET` | `/api/v1/patients/[id]/diagnoses` | `VIEW_OWN_EHR` / `VIEW_ALL_EHR` / `listPatientDiagnoses` (daftar diagnosis pasien) | `200`, `401`, `403`, `404`, `422`, `500` |

---

## 2. Implementasi Route Handler dan Validasi

### 2.1 Struktur Folder `app/api/v1` dan Implementasi Problem Details

Seluruh Route Handler versi 1 ditempatkan pada `medic/app/api/v1/`, sedangkan pembantu respons galat RFC 9457 (*Problem Details*) ditempatkan pada [`src/lib/http/problem-details.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/src/lib/http/problem-details.ts) (padanan dari `lib/api/problem.ts` pada templat modul).

```text
medic/
├── app/
│   └── api/
│       └── v1/
│           └── patients/
│               ├── route.ts                     # GET (koleksi + paginasi/filter), POST (create)
│               └── [id]/
│                   ├── route.ts                 # GET (detail), PATCH (update parsial), DELETE
│                   └── diagnoses/
│                       └── route.ts             # GET (daftar diagnosis milik pasien)
└── src/
    └── lib/
        ├── http/
        │   ├── problem-details.ts               # Helper RFC 9457 application/problem+json
        │   └── problem-details.test.ts
        └── validations/
            ├── patient.ts                       # Skema Zod body, path params, dan query params
            └── patient.test.ts
```

Isi lengkap [`src/lib/http/problem-details.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/src/lib/http/problem-details.ts):

```typescript
import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export type ProblemDetails = {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Array<{ path: string; message: string }>;
};

export function problemDetails(
  status: 400 | 422,
  title: string,
  detail: string,
  options?: {
    instance?: string;
    errors?: Array<{ path: string; message: string }>;
  },
): NextResponse<ProblemDetails> {
  const body: ProblemDetails = {
    type: 'about:blank',
    title,
    status,
    detail,
    ...(options?.instance ? { instance: options.instance } : {}),
    ...(options?.errors ? { errors: options.errors } : {}),
  };

  return NextResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

export function malformedJsonProblem(
  detail = 'Request body mengandung JSON yang tidak valid.',
  instance?: string,
): NextResponse<ProblemDetails> {
  return problemDetails(400, 'Malformed JSON', detail, { instance });
}

export function validationProblem(
  error: ZodError,
  detail = 'Request tidak memenuhi aturan validasi.',
  instance?: string,
): NextResponse<ProblemDetails> {
  const errors = error.issues.map((issue) => ({
    path: issue.path.length ? issue.path.join('.') : 'body',
    message: issue.message,
  }));

  return problemDetails(422, 'Unprocessable Content', detail, { instance, errors });
}
```

Selain helper terpusat di atas, [`app/api/v1/patients/[id]/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/patients/%5Bid%5D/route.ts) dan [`app/api/v1/patients/[id]/diagnoses/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/patients/%5Bid%5D/diagnoses/route.ts) mendefinisikan fungsi lokal `problem(status, title, detail)` yang juga mengembalikan `Content-Type: application/problem+json` untuk status `401`, `403`, `404`, `409`, dan `500`.

### 2.2 Skema Zod yang Dipakai (`src/lib/validations/patient.ts`)

Seluruh kontrak validasi input didefinisikan pada [`src/lib/validations/patient.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/src/lib/validations/patient.ts):

1. **Skema Body (`POST /api/v1/patients` dan `PATCH /api/v1/patients/[id]`):**
   - `patientApiPostSchema` (alias `createPatientSchema`): menggabungkan `patientFieldsSchema` (`medicalRecordNum` berpola `/^RM-\d{4}-\d{4}$/`, `name` 3–100 karakter, `age` integer 1–120, `gender` enum `female | male | intersex | unknown`, `eGFR` angka 5–150, `hasPenicillinAlg` boolean) dan `diagnosisFieldsSchema` (`diseaseName` 1–200, `icdCode` 1–40, `matchPercentage` 0–100, `isRareDisease` boolean, `symptoms` 10–1000, `prescribedDrug` string maks 200 atau `null`).
   - `patientApiPatchSchema`: objek `.strict()` untuk pembaruan parsial keselamatan klinis (`eGFR` opsional 5–150 dan `hasPenicillinAlg` opsional boolean) dengan `.refine(...)` yang mewajibkan minimal satu field terisi (`path: ['body']`).
2. **Skema Parameter Path (`[id]`):**
   - `patientIdParamSchema`: `z.object({ id: z.string().uuid('ID pasien tidak valid.') })` — digunakan pada `GET`, `PATCH`, `DELETE` `/api/v1/patients/[id]` serta `GET /api/v1/patients/[id]/diagnoses`.
3. **Skema Parameter Kueri (`GET /api/v1/patients`):**
   - `patientCollectionQuerySchema`:
     - `page`: `z.coerce.number().int().positive().default(1)`
     - `limit`: `z.coerce.number().int().positive().max(50, 'Limit maksimal 50.').default(20)`
     - `gender`: opsional enum `'female' | 'male' | 'intersex' | 'unknown'`
     - `medicalRecordNum`: opsional `medicalRecordNumSchema` (`/^RM-\d{4}-\d{4}$/`)
     - `isRareDisease`: opsional enum `'true' | 'false'` yang ditransformasi menjadi `boolean`
     - `ageMin`, `ageMax`: opsional integer koersi `1..120`, disertai `.refine(...)` yang memastikan `ageMin <= ageMax` jika keduanya dikirim (`path: ['ageMin']`).

### 2.3 Aturan Pemetaan Hasil ke Kode Status

| Kode Status | Kondisi Pemicu pada Route Handler | Lokasi Penanganan |
|---|---|---|
| `400 Bad Request` | 1. Body request bukan JSON valid (`request.json()` melempar galat → `malformedJsonProblem`).<br>2. Parameter kueri `GET /api/v1/patients` gagal `patientCollectionQuerySchema.safeParse(...)` (mis. `ageMin > ageMax` atau `limit > 50`). | `POST /patients`, `PATCH /patients/[id]`, `GET /patients` |
| `401 Unauthorized` | Cookie sesi `aegismed_session` tidak ada, kedaluwarsa, atau tanda tangan HMAC tidak valid (`bacaSesi()` mengembalikan `null`). | `POST /patients`, `GET/PATCH/DELETE /patients/[id]`, `GET /patients/[id]/diagnoses` |
| `403 Forbidden` | Peran sesi tidak berwenang (mis. `pasien` mencoba `POST`/`PATCH`, non-`admin` mencoba `DELETE`, atau `pasien` mengakses `id`/`medicalRecordNum` milik pasien lain / anti-IDOR). | `POST /patients`, `GET/PATCH/DELETE /patients/[id]`, `GET /patients/[id]/diagnoses` |
| `404 Not Found` | `db.patient.findUnique` mengembalikan `null`, atau Prisma `update`/`delete` melempar `PrismaClientKnownRequestError` berkode `P2025` (*record not found*). | `GET/PATCH/DELETE /patients/[id]`, `GET /patients/[id]/diagnoses` |
| `409 Conflict` | 1. Pada `POST /patients`: Prisma error `P2002` karena `medicalRecordNum` unik sudah terdaftar.<br>2. Pada `DELETE /patients/[id]`: Prisma error `P2003` (*foreign key constraint*) atau `P2014` (*required relation violation*). | `POST /patients`, `DELETE /patients/[id]` |
| `422 Unprocessable Content` | JSON atau segmen path berhasil di-parse secara sintaksis, tetapi gagal validasi skema Zod (`validationProblem`): body `POST`/`PATCH` tidak memenuhi aturan domain atau parameter path `[id]` bukan UUID valid. | `POST /patients`, `GET/PATCH/DELETE /patients/[id]`, `GET /patients/[id]/diagnoses` |
| `500 Internal Server Error` | Kegagalan tak terduga pada kueri/transaksi database atau konfigurasi runtime (`SESSION_SECRET`). | Seluruh handler `/api/v1/**` |

---

## 3. Format Galat Problem Details

Berikut adalah contoh respons lengkap (status line, header HTTP, dan body JSON) hasil eksekusi langsung `curl.exe -sS -i` ke `http://localhost:3000/api/v1` pada database dummy lokal.

### 3.1 Respons `400 Bad Request` (JSON Malformed pada `POST /api/v1/patients`)

```http
HTTP/1.1 400 Bad Request
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 15:16:09 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Malformed JSON","status":400,"detail":"Request body mengandung JSON yang tidak valid.","instance":"/api/v1/patients"}
```

*(Catatan: untuk galat parameter kueri seperti `GET /api/v1/patients?ageMin=80&ageMax=20`, respons juga berstatus `400 Bad Request` dengan `content-type: application/problem+json` dan menyertakan array `errors`, misalnya `[{"path":"ageMin","message":"ageMin tidak boleh lebih besar dari ageMax."}]`.)*

### 3.2 Respons `404 Not Found` (`GET /api/v1/patients/00000000-0000-4000-8000-000000000000`)

```http
HTTP/1.1 404 Not Found
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 15:16:13 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Not Found","status":404,"detail":"Pasien tidak ditemukan."}
```

### 3.3 Respons `409 Conflict` (Duplikasi MRN pada `POST /api/v1/patients`)

```http
HTTP/1.1 409 Conflict
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
Date: Thu, 03 Dec 2026 15:16:09 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Conflict","status":409,"detail":"Nomor rekam medis sudah digunakan."}
```

*(Catatan: pada implementasi saat ini di `app/api/v1/patients/route.ts`, respons `409` menggunakan struktur Problem Details namun header `content-type` masih `application/json`; hal ini dicatat sebagai selisih minor pada Bagian 4.3.)*

### 3.4 Respons `422 Unprocessable Entity` (`eGFR` di luar rentang pada `POST /api/v1/patients`)

```http
HTTP/1.1 422 Unprocessable Entity
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 15:16:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Unprocessable Content","status":422,"detail":"Data pasien tidak memenuhi aturan validasi.","instance":"/api/v1/patients","errors":[{"path":"eGFR","message":"eGFR maksimal 150 mL/min."}]}
```

---

## 4. Spesifikasi OpenAPI

### 4.1 Tautan Spesifikasi

- Berkas spesifikasi OpenAPI 3.1.0: [`docs/api/openapi.yaml`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/api/openapi.yaml)
- Dokumentasi HTML statis (Redoc): [`docs/api/index.html`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/api/index.html)

### 4.2 Keluaran `npx @redocly/cli lint`

Eksekusi perintah `npx --yes @redocly/cli lint docs/api/openapi.yaml` di direktori `medic/` menghasilkan **0 galat (error)** dan 2 peringatan (*warnings*) bawaan aturan default Redocly:

```text
npm notice run aegismed-ai@1.0.0 npx
npm notice run openapi lint docs/api/openapi.yaml
No configurations were provided -- using built in recommended configuration by default.

validating docs\api\openapi.yaml...
[1] docs\api\openapi.yaml:2:1 at #/info

Info object should contain `license` field.

1 | openapi: 3.1.0
2 | info:
  | ^^^^
3 |   title: AegisMed AI Patient API
4 |   version: 1.0.0

Warning was generated by the info-license rule.

Reference: https://redocly.com/docs/cli/rules/oas/info-license


[2] docs\api\openapi.yaml:7:10 at #/servers/0/url

Server `url` should not point to example.com or localhost.

5 |   description: API pasien dan diagnosis yang tersedia pada aplikasi AegisMed AI.
6 | servers:
7 |   - url: http://localhost:3000/api/v1
  |          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^
8 |     description: Server pengembangan lokal
9 | security: []

Warning was generated by the no-server-example.com rule.

Reference: https://redocly.com/docs/cli/rules/oas/no-server-example-com


docs\api\openapi.yaml: validated in 110ms

Woohoo! Your API description is valid. 🎉
You have 2 warnings.
```

### 4.3 Selisih yang Ditemukan antara Spesifikasi dan Kode, beserta Perbaikannya

Dari pemeriksaan silang antara [`docs/api/openapi.yaml`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/api/openapi.yaml) dan seluruh handler di `app/api/v1/patients/`, sebagian besar kontrak (6 operasi, skema request/response, header `Location`, kode status, hingga media type respons galat `POST`/`GET`) sudah diselaraskan saat penyusunan spesifikasi di commit `00f0a48`. Namun, terdapat empat selisih/ketidakseragaman teknis yang teridentifikasi untuk perbaikan lanjutan:

1. **Header `Content-Type` galat pada `app/api/v1/patients/route.ts` vs `[id]/route.ts`:**
   - *Temuan:* Pada [`app/api/v1/patients/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/patients/route.ts), respons `GET` `500` dan `POST` `401`, `403`, `409`, `500` memanggil `NextResponse.json(...)` tanpa header `Content-Type: application/problem+json` (sehingga `openapi.yaml` baris 90, 127, 133, 139, 151 menuliskan `application/json` agar cocok dengan kode aktual), padahal seluruh rute di `[id]/route.ts` dan `[id]/diagnoses/route.ts` memakai `application/problem+json`.
   - *Rencana/Arah Perbaikan:* Tambahkan `{ headers: { 'Content-Type': 'application/problem+json' } }` pada respons galat tersebut di `app/api/v1/patients/route.ts` dan ubah media type respons terkait di `openapi.yaml` menjadi `application/problem+json`.
2. **Deklarasi Keamanan `security: []` di `openapi.yaml` vs Autentikasi Cookie Sesi:**
   - *Temuan:* `docs/api/openapi.yaml` menetapkan `security: []` di tingkat root dan tiap operasi tanpa mendefinisikan `components.securitySchemes`, meskipun handler `POST /patients`, `GET/PATCH/DELETE /patients/{id}`, dan `GET /patients/{id}/diagnoses` secara nyata memeriksa cookie `aegismed_session` melalui `bacaSesi()`.
   - *Rencana/Arah Perbaikan:* Definisikan skema keamanan `cookieAuth` (`type: apiKey`, `in: cookie`, `name: aegismed_session`) pada `components.securitySchemes` dan terapkan pada lima operasi terproteksi (sambil tetap membiarkan `GET /patients` dengan `security: []`).
3. **Nilai `instance` pada `validationProblem` Parameter Path `[id]`:**
   - *Temuan:* Pada [`app/api/v1/patients/[id]/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/patients/%5Bid%5D/route.ts) (baris 31, 65, 116) dan [`diagnoses/route.ts`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/app/api/v1/patients/%5Bid%5D/diagnoses/route.ts) (baris 24), saat parameter path UUID tidak valid, field `instance` diisi string statis `'/api/v1/patients'` alih-alih path lengkap permintaan (`request.nextUrl.pathname`, seperti `/api/v1/patients/not-a-uuid`).
   - *Rencana/Arah Perbaikan:* Ubah parameter `instance` dari `'/api/v1/patients'` menjadi `request.nextUrl.pathname` agar konsisten dengan `GET/POST /patients` dan validasi body `PATCH`.
4. **Redaksi Deskripsi `GET /patients/{id}` pada `openapi.yaml`:**
   - *Temuan:* Deskripsi pada baris 167 `openapi.yaml` menyebut *"beserta diagnosis terbaru"*, sedangkan implementasi Prisma di `[id]/route.ts` mengambil seluruh daftar diagnosis yang diurutkan terbaru lebih dulu (`orderBy: { createdAt: 'desc' }`).
   - *Rencana/Arah Perbaikan:* Perjelas deskripsi pada `openapi.yaml` menjadi *"beserta daftar diagnosis dari yang terbaru"* agar sesuai dengan skema array `diagnoses`.

---

## 5. Hasil Pengujian Manual

Pengujian dijalankan langsung terhadap server lokal Next.js (`http://localhost:3000/api/v1`) yang terhubung ke PostgreSQL lokal (`aegismed_db`, port `5433`) menggunakan `curl.exe -sS -i` dan data sintetis sesuai skenario pada [`docs/api/patient-api-tests.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/api/patient-api-tests.md) ditambah 2 kasus uji batas paginasi dan idempotensi `DELETE`.

### 5.1 Tabel Hasil Pengujian (17 Kasus Uji)

| No | Permintaan | Status Harapan | Status Aktual | Lulus/Gagal |
|:---:|---|:---:|:---:|:---:|
| 01 | `GET /api/v1/patients?medicalRecordNum=RM-2026-0101` | `200` | `200 OK` | **Lulus** |
| 02 | `GET /api/v1/patients?ageMin=80&ageMax=20` | `400` | `400 Bad Request` | **Lulus** |
| 03 | `POST /api/v1/patients` tanpa cookie sesi | `401` | `401 Unauthorized` | **Lulus** |
| 04 | `POST /api/v1/patients` dengan cookie sesi peran `pasien` | `403` | `403 Forbidden` | **Lulus** |
| 05 | `POST /api/v1/patients` dengan body valid & cookie sesi `dokter` (`RM-2026-9901`) | `201` + header `Location` | `201 Created` + `location: /api/v1/patients/bb40e2d8-...` | **Lulus** |
| 06 | `POST /api/v1/patients` ulang dengan `medicalRecordNum` duplikat (`RM-2026-9901`) | `409` | `409 Conflict` | **Lulus** |
| 07 | `POST /api/v1/patients` dengan body JSON malformed (`{"medicalRecordNum":`) | `400` | `400 Bad Request` | **Lulus** |
| 08 | `POST /api/v1/patients` dengan `eGFR: 151` (di luar rentang 5–150) & sesi `dokter` | `422` | `422 Unprocessable Entity` | **Lulus** |
| 09 | `GET /api/v1/patients/bb40e2d8-...` dengan cookie sesi `dokter` | `200` | `200 OK` | **Lulus** |
| 10 | `GET /api/v1/patients/not-a-uuid` (ID bukan UUID) | `422` | `422 Unprocessable Entity` | **Lulus** |
| 11 | `GET /api/v1/patients/00000000-0000-4000-8000-000000000000` (UUID tidak ada) | `404` | `404 Not Found` | **Lulus** |
| 12 | `GET /api/v1/patients/bb40e2d8-.../diagnoses` dengan sesi `dokter` | `200` | `200 OK` | **Lulus** |
| 13 | `PATCH /api/v1/patients/bb40e2d8-...` (`{"eGFR":75.5,"hasPenicillinAlg":true}`) | `200` | `200 OK` | **Lulus** |
| 14 | `PATCH /api/v1/patients/bb40e2d8-...` dengan objek kosong `{}` | `422` | `422 Unprocessable Entity` | **Lulus** |
| 15 | `DELETE /api/v1/patients/bb40e2d8-...` dengan cookie sesi `admin` | `204` (tanpa body) | `204 No Content` | **Lulus** |
| 16 | `GET /api/v1/patients?limit=51` (melebihi batas maksimum paginasi `50`) | `400` | `400 Bad Request` | **Lulus** |
| 17 | `DELETE /api/v1/patients/bb40e2d8-...` setelah dihapus pada uji 15 (sesi `admin`) | `404` | `404 Not Found` | **Lulus** |

### 5.2 Persentase Kelulusan

- **Jumlah Kasus Uji :** 17 skenario (melampaui minimal 12 kasus uji)
- **Kasus Lulus :** 17 kasus
- **Kasus Gagal :** 0 kasus
- **Persentase Lulus :** **100%** (memenuhi target minimal 90%)

### 5.3 Bukti Keluaran `curl -i`

Cuplikan keluaran aktual `curl.exe -sS -i` (kasus 01, 05, 13, 15, dan 16; keluaran kasus galat 400, 404, 409, dan 422 tercantum lengkap pada Bagian 3):

```http
# Kasus 01 — GET koleksi terfilter MRN seed (200 OK)
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
Date: Thu, 03 Dec 2026 15:16:09 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"data":[{"id":"e6d4dc62-a3b0-417f-ab46-c339d1ad1ac3","medicalRecordNum":"RM-2026-0101","name":"PAT-DEMO-SEED-ONLY","age":42,"gender":"unknown","eGFR":90,"hasPenicillinAlg":false,"createdAt":"2026-11-07T09:50:58.705Z","updatedAt":"2026-11-07T09:50:58.705Z","diagnoses":[{"id":"21362969-2f30-47df-a45a-a54947c74ba9","patientId":"e6d4dc62-a3b0-417f-ab46-c339d1ad1ac3","diseaseName":"Demo assessment — clinician review required","icdCode":"UNVERIFIED","matchPercentage":0,"isRareDisease":false,"symptomsInput":"Synthetic seed record. No real patient information.","prescribedDrug":null,"digitalSignature":null,"createdAt":"2026-11-07T09:50:58.705Z","updatedAt":"2026-11-07T09:50:58.705Z"}]}],"meta":{"page":1,"limit":20,"total":1,"totalPages":1}}

# Kasus 05 — POST pasien sintetis + diagnosis awal (201 Created + Location)
HTTP/1.1 201 Created
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
location: /api/v1/patients/bb40e2d8-52e9-4f5a-b563-5ecb55990528
Date: Thu, 03 Dec 2026 15:16:09 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"data":{"id":"bb40e2d8-52e9-4f5a-b563-5ecb55990528","medicalRecordNum":"RM-2026-9901","name":"PAT-14c7592b54dce91fd8d9ff0e1c822747d848206b60beac4f9b6ee1696c37d588","age":42,"gender":"unknown","eGFR":90,"hasPenicillinAlg":false,"createdAt":"2026-12-03T15:16:09.722Z","updatedAt":"2026-12-03T15:16:09.722Z","diagnoses":[{"id":"9edad070-4d1f-4d64-b257-128271231baa","patientId":"bb40e2d8-52e9-4f5a-b563-5ecb55990528","diseaseName":"Synthetic API Test Condition","icdCode":"UNVERIFIED","matchPercentage":0,"isRareDisease":false,"symptomsInput":"Synthetic API test fixture. No real patient information.","prescribedDrug":null,"digitalSignature":null,"createdAt":"2026-12-03T15:16:09.722Z","updatedAt":"2026-12-03T15:16:09.722Z"}]}}

# Kasus 13 — PATCH data keselamatan pasien uji (200 OK)
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
Date: Thu, 03 Dec 2026 15:16:16 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"data":{"id":"bb40e2d8-52e9-4f5a-b563-5ecb55990528","medicalRecordNum":"RM-2026-9901","name":"PAT-14c7592b54dce91fd8d9ff0e1c822747d848206b60beac4f9b6ee1696c37d588","age":42,"gender":"unknown","eGFR":75.5,"hasPenicillinAlg":true,"createdAt":"2026-12-03T15:16:09.722Z","updatedAt":"2026-12-03T15:16:16.218Z","diagnoses":[{"id":"9edad070-4d1f-4d64-b257-128271231baa","patientId":"bb40e2d8-52e9-4f5a-b563-5ecb55990528","diseaseName":"Synthetic API Test Condition","icdCode":"UNVERIFIED","matchPercentage":0,"isRareDisease":false,"symptomsInput":"Synthetic API test fixture. No real patient information.","prescribedDrug":null,"digitalSignature":null,"createdAt":"2026-12-03T15:16:09.722Z","updatedAt":"2026-12-03T15:16:09.722Z"}]}}

# Kasus 15 — DELETE pasien uji dengan sesi admin (204 No Content)
HTTP/1.1 204 No Content
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
Date: Thu, 03 Dec 2026 15:16:16 GMT
Connection: keep-alive
Keep-Alive: timeout=5

# Kasus 16 — GET koleksi melebihi batas limit=50 (400 Bad Request)
HTTP/1.1 400 Bad Request
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 15:16:16 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Invalid Query Parameters","status":400,"detail":"Query parameters tidak valid.","instance":"/api/v1/patients","errors":[{"path":"limit","message":"Limit maksimal 50."}]}
```

Selain pengujian manual HTTP di atas, verifikasi unit dan tipe statis ikut lolos setelah perubahan terakhir:
- `npm test` → **25/25 unit test lolos** (termasuk `src/lib/http/problem-details.test.ts` dan `src/lib/validations/patient.test.ts`).
- `npx tsc --noEmit` → **0 error** (exit code `0`).

---

## 6. Keputusan Teknis dan Kendala

1. **Pemisahan `400 Bad Request` vs `422 Unprocessable Content`:**
   - Status **`400`** dipilih untuk kegagalan *parsing* sintaksis pada tingkat transport atau kueri URL: (a) body HTTP tidak dapat di-parse sebagai JSON oleh `request.json()` (`malformedJsonProblem`), dan (b) parameter kueri URL `GET /api/v1/patients` melanggar tipe/batasan (misalnya `ageMin > ageMax` atau `limit > 50`).
   - Status **`422`** dipilih ketika pesan HTTP sudah ter-parse secara sintaksis, tetapi muatan datanya melanggar aturan skema domain Zod (`validationProblem`), misalnya `eGFR: 151`, format `RM-XXXX-XXXX` keliru, payload `PATCH` berupa objek kosong `{}`, atau segmen path `:id` bukan UUID yang sah. Pemisahan ini memudahkan klien membedakan kesalahan format serialisasi JSON dengan kesalahan validasi isian formulir/domain.
2. **Penanganan `409 Conflict` pada `DELETE /api/v1/patients/[id]`:**
   - Meskipun pada [`prisma/schema.prisma`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/prisma/schema.prisma) relasi `DiagnosisRecord.patient` memakai `onDelete: Cascade` (sehingga penghapusan `Patient` beserta diagnosisnya berjalan bersih dan mengembalikan `204 No Content`), handler `DELETE` tetap menangkap galat Prisma `P2003` (*foreign key constraint failed*) dan `P2014` (*required relation violation*) lalu memetakannya ke `409 Conflict`. Keputusan defensif ini menjaga API tetap aman apabila ke depan ditambahkan tabel relasi baru (seperti log audit atau resep terkunci) tanpa perilaku cascade.
3. **Batas Maksimum Paginasi (`limit <= 50`, default `20`):**
   - `patientCollectionQuerySchema` menetapkan `default(20)` dan batas keras `max(50)`. Setiap entri pasien pada `GET /api/v1/patients` ikut memuat array relasi `diagnoses` (`include: { diagnoses: ... }`). Membatasi `take <= 50` mencegah kueri database berat, lonjakan memori serialisasi JSON di server Next.js, serta potensi penyalahgunaan pengunduhan massal (*oversized response*).
4. **Kendala yang Dihadapi:**
   - **Pengujian `curl` lokal melewati variabel lingkungan proxy:** Saat menjalankan `curl.exe` ke `http://localhost:3000/api/v1`, sistem lingkungan sempat mengarahkan trafik ke proxy yang menolak port 3000 (`403 Port 3000 not allowed for HTTP`). Solusinya adalah menambahkan flag `--noproxy "*"` pada `curl.exe` untuk pengujian lokal.
   - **Inkonsistensi minor header `Content-Type` dan `security: []` pada `route.ts` / `openapi.yaml`:** Sebagaimana dirinci pada Bagian 4.3, `POST /patients` untuk galat `401`/`403`/`409`/`500` masih menghasilkan `application/json` alih-alih `application/problem+json`.

---

## 7. Catatan Pemanfaatan AI

* **Alat AI yang Digunakan:**  
  Antigravity Coding Assistant — Gemini 4 Hydrogen (High).
* **Perintah Utama (*Prompt*):**  
  *"Kerjakan dokumen teknis Modul 8 (RESTful API dengan Route Handlers) berdasarkan implementasi aktual proyek dan masukkan ke dalam folder Praktikum."*
* **Bagian yang Digunakan / Dibantu AI:**  
  1. Mengaudit kode sumber Route Handler `app/api/v1/patients/**`, skema Zod `src/lib/validations/patient.ts`, helper `src/lib/http/problem-details.ts`, dan spesifikasi `docs/api/openapi.yaml` untuk mengidentifikasi pemetaan status dan selisih implementasi.
  2. Menjalankan verifikasi otomatis (`npx @redocly/cli lint`, `npm test`, `npx tsc --noEmit`) serta mengeksekusi 17 skenario pengujian `curl.exe -sS -i` terhadap server Next.js + PostgreSQL lokal dengan cookie sesi terotentikasi dan data sintetis.
  3. Menyusun dokumen teknis lengkap [`docs/Praktikum/modul-08.md`](file:///d:/nyoba%20coding/Pemograman%20web/projek/medic/docs/Praktikum/modul-08.md).
* **Cara Memverifikasinya:**  
  1. **Linting OpenAPI:** Menjalankan `npx --yes @redocly/cli lint docs/api/openapi.yaml` — menghasilkan 0 galat (*valid*, 2 peringatan non-blokir).
  2. **Unit Test & Type Check:** Menjalankan `npm test` (25/25 tes lolos) dan `npx tsc --noEmit` (0 galat TypeScript).
  3. **Pengujian End-to-End HTTP (`curl -i`):** Menjalankan 17 skenario uji pada server Next.js lokal + database dummy PostgreSQL (seluruh 17 skenario cocok dengan status harapan, 100% lulus, dan data uji `RM-2026-9901` dibersihkan kembali pada skenario 15).
