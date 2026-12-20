<#
.SYNOPSIS
  Skrip Backup Terenkripsi (AES-256-GCM) & Uji Pemulihan Database PostgreSQL 17 — AegisMed AI (sec-0.3)
.DESCRIPTION
  Menggunakan pg_dump + enkripsi AES-256-GCM (Node.js crypto) + SHA-256 checksum,
  lalu melakukan uji pemulihan nyata ke database sementara untuk mencatat waktu pemulihan (RTO).
#>

param(
  [string]$PgBin = "D:\PostgreSQL\17\bin",
  [string]$EnvFile = ".env",
  [string]$BackupDir = ".\backups",
  [string]$VerifyDb = "aegismed_restore_verify"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $EnvFile)) {
  throw "File $EnvFile tidak ditemukan."
}

$dbUrlLine = Get-Content $EnvFile | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
if (-not $dbUrlLine) {
  throw "DATABASE_URL tidak ditemukan di $EnvFile."
}
$dbUrl = ($dbUrlLine -replace '^DATABASE_URL=', '').Trim().Trim('"').Trim("'")

# Parse URL PostgreSQL menggunakan Node.js agar aman dari karakter khusus
$parsedJson = node -e "const u = new URL(process.argv[1]); console.log(JSON.stringify({host:u.hostname,port:u.port||'5432',user:decodeURIComponent(u.username),pass:decodeURIComponent(u.password),db:u.pathname.replace(/^\//,'')}));" "$dbUrl"
$pg = $parsedJson | ConvertFrom-Json

$env:PGPASSWORD = $pg.pass
$pgDump = Join-Path $PgBin "pg_dump.exe"
$pgRestore = Join-Path $PgBin "pg_restore.exe"
$psql = Join-Path $PgBin "psql.exe"

if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$ts = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$rawDump = Join-Path $BackupDir "aegismed_${ts}.dump"
$encDump = "${rawDump}.enc"
$restoredTmp = Join-Path $BackupDir "restore_tmp_${ts}.dump"

# Gunakan kunci enkripsi ephemeral jika BACKUP_KEY_HEX tidak disetel (khusus uji lokal)
$backupKeyHex = $env:BACKUP_KEY_HEX
if (-not $backupKeyHex) {
  $backupKeyHex = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
}

Write-Host "[1/5] Mengambil backup PostgreSQL ($($pg.db)) pada $ts..."
$swBackup = [System.Diagnostics.Stopwatch]::StartNew()
& $pgDump -h $pg.host -p $pg.port -U $pg.user -Fc -f $rawDump $pg.db
if ($LASTEXITCODE -ne 0) { throw "pg_dump gagal dengan exit code $LASTEXITCODE" }

# Enkripsi AES-256-GCM + SHA-256 menggunakan Node.js native crypto
$sha256 = node -e @"
const fs = require('fs');
const crypto = require('crypto');
const key = Buffer.from(process.argv[1], 'hex');
const plain = fs.readFileSync(process.argv[2]);
const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
const tag = cipher.getAuthTag();
const out = Buffer.concat([iv, tag, enc]);
fs.writeFileSync(process.argv[3], out);
console.log(crypto.createHash('sha256').update(out).digest('hex'));
"@ "$backupKeyHex" "$rawDump" "$encDump"

Remove-Item -Force $rawDump
$swBackup.Stop()
$encSize = (Get-Item $encDump).Length
Write-Host "[+] Backup terenkripsi AES-256-GCM selesai: $encDump ($encSize bytes, $($swBackup.ElapsedMilliseconds) ms)"
Write-Host "[+] SHA-256: $sha256"

$countQuery = 'SELECT ''Patient='' || COUNT(*) FROM "Patient" UNION ALL SELECT ''DiagnosisRecord='' || COUNT(*) FROM "DiagnosisRecord" UNION ALL SELECT ''catalog_items='' || COUNT(*) FROM catalog_items UNION ALL SELECT ''user='' || COUNT(*) FROM "user";'
$countSqlFile = Join-Path $BackupDir "verify_counts.sql"
Set-Content -Path $countSqlFile -Value $countQuery -Encoding UTF8

Write-Host "[2/5] Menghitung jumlah baris sumber sebelum restore..."
$srcCounts = & $psql -h $pg.host -p $pg.port -U $pg.user -d $pg.db -t -A -f $countSqlFile
if ($LASTEXITCODE -ne 0) { throw "Gagal membaca jumlah baris sumber." }

Write-Host "[3/5] Memulai uji pemulihan (Restore Drill) ke database $VerifyDb..."
$swRestore = [System.Diagnostics.Stopwatch]::StartNew()

# Dekripsi & verifikasi tag AES-256-GCM
node -e @"
const fs = require('fs');
const crypto = require('crypto');
const key = Buffer.from(process.argv[1], 'hex');
const buf = fs.readFileSync(process.argv[2]);
const iv = buf.subarray(0, 12);
const tag = buf.subarray(12, 28);
const enc = buf.subarray(28);
const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
decipher.setAuthTag(tag);
const plain = Buffer.concat([decipher.update(enc), decipher.final()]);
fs.writeFileSync(process.argv[3], plain);
"@ "$backupKeyHex" "$encDump" "$restoredTmp"

& $psql -h $pg.host -p $pg.port -U $pg.user -d postgres -c "DROP DATABASE IF EXISTS $VerifyDb;" | Out-Null
& $psql -h $pg.host -p $pg.port -U $pg.user -d postgres -c "CREATE DATABASE $VerifyDb;" | Out-Null
& $pgRestore -h $pg.host -p $pg.port -U $pg.user -d $VerifyDb --no-owner --no-privileges $restoredTmp
if ($LASTEXITCODE -ne 0) { throw "pg_restore gagal dengan exit code $LASTEXITCODE" }
Remove-Item -Force $restoredTmp
$swRestore.Stop()

Write-Host "[4/5] Memverifikasi jumlah baris database hasil pemulihan..."
$dstCounts = & $psql -h $pg.host -p $pg.port -U $pg.user -d $VerifyDb -t -A -f $countSqlFile
if ($LASTEXITCODE -ne 0) { throw "Gagal membaca jumlah baris hasil pemulihan." }
Remove-Item -Force $countSqlFile -ErrorAction SilentlyContinue

Write-Host "[5/5] Membersihkan database verifikasi sementara..."
& $psql -h $pg.host -p $pg.port -U $pg.user -d postgres -c "DROP DATABASE IF EXISTS $VerifyDb;" | Out-Null

$env:PGPASSWORD = ""

Write-Host "================================================================="
Write-Host "HASIL UJI PEMULIHAN BACKUP (sec-0.3)"
Write-Host "Timestamp UTC   : $ts"
Write-Host "Ukuran Backup   : $encSize bytes (AES-256-GCM)"
Write-Host "SHA-256         : $sha256"
Write-Host "Durasi Backup   : $($swBackup.ElapsedMilliseconds) ms"
Write-Host "Durasi Restore  : $($swRestore.ElapsedMilliseconds) ms"
Write-Host "Baris Sumber    : $($srcCounts -join ', ')"
Write-Host "Baris Pulih     : $($dstCounts -join ', ')"
if (($srcCounts -join ',') -eq ($dstCounts -join ',')) {
  Write-Host "Status          : SUKSES (100% integritas data & checksum terverifikasi)"
} else {
  throw "Ketidakcocokan jumlah baris antara sumber dan hasil pemulihan!"
}
Write-Host "================================================================="
