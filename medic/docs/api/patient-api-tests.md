# Pengujian API Pasien

Dokumen ini mencakup enam operasi REST yang tercantum di [OpenAPI](./openapi.yaml). Kontrak, body, dan status diambil dari handler API, skema Zod, helper problem details, dan seed Prisma saat ini.

## Ketentuan dan setup

- Jalankan hanya terhadap aplikasi lokal yang dipastikan memakai database dummy/sintetis. Jangan arahkan ke staging atau produksi.
- Pengujian ini belum dijalankan. Kolom **Aktual** dan **Pass/Fail** sengaja dibiarkan kosong; status expected bukan bukti hasil.
- Buka `http://localhost:3000/masuk` dan masuk dengan akun uji lokal yang sesuai peran. Ambil nilai cookie `aegismed_session` dari browser dan simpan lokal sebagai `$doctorCookie`, `$patientCookie`, atau `$adminCookie`. Jangan commit nilai cookie.
- Daftar pasien dapat dibaca tanpa sesi. Seed Prisma memakai MRN sintetis `RM-2026-0101`, tetapi ID pasien dibangkitkan Prisma saat seed pertama kali membuatnya; jangan mengasumsikan ID dari dokumen lama.
- Gunakan MRN uji yang belum dipakai untuk create, misalnya `RM-2026-9901`. Pastikan belum ada pada database dummy terlebih dahulu; ubah semua pemakaian MRN di bawah jika ternyata sudah ada.
- Skenario berurutan yang memakai pasien hasil create memerlukan ID UUID dari field `data.id` atau header `Location` pada skenario 05. Ganti `<CREATED_PATIENT_UUID>` dengan UUID itu. Untuk skenario 11, ganti `<ABSENT_PATIENT_UUID>` dengan UUID valid yang telah dipastikan tidak ada.
- Skenario 05 membuat pasien, 13 mengubahnya, dan 15 menghapus pasien uji tersebut. Jangan gunakan ID pasien seed atau data lain untuk skenario mutasi.
- Contoh perintah memakai PowerShell dan `curl.exe`; `-i` menampilkan status/header agar hasil bisa dicatat setelah eksekusi.

```powershell
$base = 'http://localhost:3000/api/v1'
$doctorCookie = 'aegismed_session=<COOKIE_DOKTER_DARI_LOGIN_LOKAL>'
$patientCookie = 'aegismed_session=<COOKIE_PASIEN_DARI_LOGIN_LOKAL>'
$adminCookie = 'aegismed_session=<COOKIE_ADMIN_DARI_LOGIN_LOKAL>'
$patientId = '<CREATED_PATIENT_UUID>'
$absentId = '<ABSENT_PATIENT_UUID>'
$createBody = '{"medicalRecordNum":"RM-2026-9901","name":"Synthetic API Test Patient","age":42,"gender":"unknown","eGFR":90,"hasPenicillinAlg":false,"diseaseName":"Synthetic API Test Condition","icdCode":"UNVERIFIED","matchPercentage":0,"isRareDisease":false,"symptoms":"Synthetic API test fixture. No real patient information.","prescribedDrug":null}'
```

## Matriks 15 skenario

| ID | Skenario | Expected | Aktual | Pass/Fail |
|---|---|---:|---|---|
| 01 | GET koleksi terfilter dengan MRN seed `RM-2026-0101` | 200 |  |  |
| 02 | GET koleksi dengan `ageMin` lebih besar daripada `ageMax` | 400 |  |  |
| 03 | POST pasien tanpa sesi | 401 |  |  |
| 04 | POST pasien dengan sesi peran pasien | 403 |  |  |
| 05 | POST body valid dengan sesi dokter | 201 dan `Location` |  |  |
| 06 | POST ulang MRN yang dibuat pada 05 | 409 |  |  |
| 07 | POST JSON malformed dengan sesi dokter | 400 |  |  |
| 08 | POST body tidak valid (`eGFR` di atas 150) dengan sesi dokter | 422 |  |  |
| 09 | GET detail UUID pasien yang dibuat pada 05 dengan sesi dokter | 200 |  |  |
| 10 | GET detail dengan ID bukan UUID | 422 |  |  |
| 11 | GET detail UUID valid yang tidak ada dengan sesi dokter | 404 |  |  |
| 12 | GET diagnosis pasien yang dibuat pada 05 dengan sesi dokter | 200 |  |  |
| 13 | PATCH pasien uji dengan field yang valid dan sesi dokter | 200 |  |  |
| 14 | PATCH pasien uji dengan object kosong dan sesi dokter | 422 |  |  |
| 15 | DELETE pasien uji yang dibuat pada 05 dengan sesi admin | 204 tanpa body |  |  |

## Perintah curl

### 01 — GET koleksi pasien seed (200)

MRN ini berasal dari `prisma/seed.ts`; hasil `data` boleh kosong jika seed belum dijalankan.

```powershell
curl.exe -sS -i "$base/patients?medicalRecordNum=RM-2026-0101"
```

### 02 — Parameter rentang usia tidak valid (400)

```powershell
curl.exe -sS -i "$base/patients?ageMin=80&ageMax=20"
```

### 03 — POST tanpa sesi (401)

Handler memeriksa sesi sebelum membaca body; request ini tidak membuat data.

```powershell
curl.exe -sS -i -H "Content-Type: application/json" --data-raw $createBody "$base/patients"
```

### 04 — POST dengan sesi pasien (403)

```powershell
curl.exe -sS -i -b $patientCookie -H "Content-Type: application/json" --data-raw $createBody "$base/patients"
```

### 05 — POST pasien dan diagnosis awal (201)

Simpan UUID `data.id` dari body respons sebagai `$patientId`; header `Location` juga mengandung path pasien.

```powershell
curl.exe -sS -i -b $doctorCookie -H "Content-Type: application/json" --data-raw $createBody "$base/patients"
```

### 06 — POST MRN duplikat dari skenario 05 (409)

```powershell
curl.exe -sS -i -b $doctorCookie -H "Content-Type: application/json" --data-raw $createBody "$base/patients"
```

### 07 — JSON malformed dengan sesi dokter (400)

```powershell
curl.exe -sS -i -b $doctorCookie -H "Content-Type: application/json" --data-raw '{"medicalRecordNum":' "$base/patients"
```

### 08 — eGFR di luar batas Zod (422)

Body lengkap ini hanya mengubah `eGFR` dari body valid; validasi terjadi sebelum insert.

```powershell
$invalidBody = '{"medicalRecordNum":"RM-2026-9902","name":"Synthetic Invalid API Test","age":42,"gender":"unknown","eGFR":151,"hasPenicillinAlg":false,"diseaseName":"Synthetic API Test Condition","icdCode":"UNVERIFIED","matchPercentage":0,"isRareDisease":false,"symptoms":"Synthetic API test fixture. No real patient information.","prescribedDrug":null}'
curl.exe -sS -i -b $doctorCookie -H "Content-Type: application/json" --data-raw $invalidBody "$base/patients"
```

### 09 — GET detail pasien hasil create (200)

```powershell
curl.exe -sS -i -b $doctorCookie "$base/patients/$patientId"
```

### 10 — GET ID bukan UUID (422)

Validasi ID dilakukan sebelum pemeriksaan sesi.

```powershell
curl.exe -sS -i "$base/patients/not-a-uuid"
```

### 11 — GET UUID valid yang tidak ada (404)

Ganti placeholder dengan UUID valid yang sudah dipastikan tidak ada di database dummy.

```powershell
curl.exe -sS -i -b $doctorCookie "$base/patients/$absentId"
```

### 12 — GET diagnosis pasien hasil create (200)

```powershell
curl.exe -sS -i -b $doctorCookie "$base/patients/$patientId/diagnoses"
```

### 13 — PATCH data keselamatan pasien uji (200)

```powershell
$patchBody = '{"eGFR":75.5,"hasPenicillinAlg":true}'
curl.exe -sS -i -b $doctorCookie -H "Content-Type: application/json" --data-raw $patchBody -X PATCH "$base/patients/$patientId"
```

### 14 — PATCH object kosong (422)

```powershell
curl.exe -sS -i -b $doctorCookie -H "Content-Type: application/json" --data-raw '{}' -X PATCH "$base/patients/$patientId"
```

### 15 — DELETE pasien uji dengan sesi admin (204)

Jalankan hanya setelah memastikan `$patientId` menunjuk pasien yang dibuat pada skenario 05.

```powershell
curl.exe -sS -i -b $adminCookie -X DELETE "$base/patients/$patientId"
```

## Bruno: enam request dan assertion status

Buat environment Bruno dengan `baseUrl` bernilai `http://localhost:3000/api/v1`, `doctorSessionToken`, `patientSessionToken`, `adminSessionToken`, dan `patientId`. Isi variabel sesi hanya dengan nilai token cookie dari sesi lokal (tanpa awalan `aegismed_session=`). Untuk request berautentikasi, tambahkan header `Cookie: aegismed_session={{doctorSessionToken}}` (ganti variabel sesuai peran). Gunakan JSON body yang sama dengan skenario curl terkait. `patientId` diisi dari respons create skenario B04.

Semua request berikut belum dijalankan; kolom aktual dan pass/fail tetap kosong. Masukkan assertion yang sesuai pada tab **Tests** di setiap request Bruno.

| ID | Request Bruno | Expected | Aktual | Pass/Fail |
|---|---|---:|---|---|
| B01 | `GET {{baseUrl}}/patients?medicalRecordNum=RM-2026-0101` | 200 |  |  |
| B02 | `GET {{baseUrl}}/patients?ageMin=80&ageMax=20` | 400 |  |  |
| B03 | `POST {{baseUrl}}/patients`, tanpa Cookie | 401 |  |  |
| B04 | `POST {{baseUrl}}/patients`, sesi dokter, body create valid | 201 |  |  |
| B05 | `GET {{baseUrl}}/patients/{{patientId}}/diagnoses`, sesi dokter | 200 |  |  |
| B06 | `DELETE {{baseUrl}}/patients/{{patientId}}`, sesi admin | 204 |  |  |

Assertion status Bruno:

```javascript
// B01
test("Status 200", function () {
  expect(res.getStatus()).to.equal(200);
});

// B02
test("Status 400", function () {
  expect(res.getStatus()).to.equal(400);
});

// B03
test("Status 401", function () {
  expect(res.getStatus()).to.equal(401);
});

// B04
test("Status 201", function () {
  expect(res.getStatus()).to.equal(201);
});

// B05
test("Status 200", function () {
  expect(res.getStatus()).to.equal(200);
});

// B06
test("Status 204", function () {
  expect(res.getStatus()).to.equal(204);
});
```

B04 dan B06 mengubah database. Jalankan hanya terhadap database dummy lokal; gunakan ID pasien yang dibuat pada B04 agar B06 tidak menghapus data seed.
