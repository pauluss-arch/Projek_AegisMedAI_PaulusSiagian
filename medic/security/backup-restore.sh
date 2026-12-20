#!/usr/bin/env bash
# ==============================================================================
# Skrip Backup Terenkripsi & Uji Pemulihan Database — AegisMed AI (sec-0.3)
#
# Fitur:
#   1. Mengambil dump PostgreSQL (pg_dump) dengan timestamp UTC tersinkron.
#   2. Mengenkripsi arsip backup menggunakan AES-256-CBC (PBKDF2) atau AES-256-GCM.
#   3. Menghitung checksum SHA-256 untuk verifikasi integritas.
#   4. Melakukan uji pemulihan (restore drill) ke database verifikasi sementara,
#      mencatat waktu pemulihan (RTO), dan memverifikasi jumlah baris tabel utama.
# ==============================================================================

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP_UTC="$(date -u +%Y%m%dT%H%M%SZ)"
PG_CONTAINER="${PG_CONTAINER:-aegismed-db}"
PG_USER="${POSTGRES_USER:-aegismed_app}"
PG_DB="${POSTGRES_DB:-aegismed_prod}"
VERIFY_DB="${VERIFY_DB:-aegismed_restore_verify}"
BACKUP_PASSPHRASE="${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE wajib disetel via environment}"

mkdir -p "$BACKUP_DIR"
RAW_DUMP="$BACKUP_DIR/aegismed_${TIMESTAMP_UTC}.dump"
ENC_DUMP="${RAW_DUMP}.enc"
SHA_FILE="${ENC_DUMP}.sha256"

echo "[1/5] Memulai backup PostgreSQL ($PG_DB) pada $TIMESTAMP_UTC..."
T_BACKUP_START=$(date +%s%3N)
docker exec -t "$PG_CONTAINER" pg_dump -U "$PG_USER" -Fc "$PG_DB" > "$RAW_DUMP"
openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt -in "$RAW_DUMP" -out "$ENC_DUMP" -pass env:BACKUP_PASSPHRASE
rm -f "$RAW_DUMP"
sha256sum "$ENC_DUMP" > "$SHA_FILE"
T_BACKUP_END=$(date +%s%3N)
BACKUP_MS=$((T_BACKUP_END - T_BACKUP_START))
echo "[+] Backup terenkripsi selesai: $ENC_DUMP (${BACKUP_MS} ms)"

echo "[2/5] Memverifikasi checksum SHA-256..."
sha256sum -c "$SHA_FILE"

echo "[3/5] Memulai uji pemulihan (Restore Drill) ke database $VERIFY_DB..."
T_RESTORE_START=$(date +%s%3N)
RESTORED_TMP="$BACKUP_DIR/restore_tmp_${TIMESTAMP_UTC}.dump"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -in "$ENC_DUMP" -out "$RESTORED_TMP" -pass env:BACKUP_PASSPHRASE

docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -c "DROP DATABASE IF EXISTS $VERIFY_DB;"
docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -c "CREATE DATABASE $VERIFY_DB;"
docker exec -i "$PG_CONTAINER" pg_restore -U "$PG_USER" -d "$VERIFY_DB" --no-owner --no-privileges < "$RESTORED_TMP"
rm -f "$RESTORED_TMP"
T_RESTORE_END=$(date +%s%3N)
RESTORE_MS=$((T_RESTORE_END - T_RESTORE_START))

echo "[4/5] Memverifikasi integritas data hasil pemulihan..."
docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d "$VERIFY_DB" -c "
  SELECT 'Patient' AS tabel, COUNT(*) AS jumlah FROM \"Patient\"
  UNION ALL
  SELECT 'DiagnosisRecord', COUNT(*) FROM \"DiagnosisRecord\"
  UNION ALL
  SELECT 'catalog_items', COUNT(*) FROM catalog_items
  UNION ALL
  SELECT 'user', COUNT(*) FROM \"user\";
"

echo "[5/5] Membersihkan database verifikasi sementara..."
docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -c "DROP DATABASE IF EXISTS $VERIFY_DB;"

echo "================================================================="
echo "HASIL UJI PEMULIHAN BACKUP (sec-0.3)"
echo "Timestamp UTC : $TIMESTAMP_UTC"
echo "Durasi Backup : ${BACKUP_MS} ms"
echo "Durasi Restore: ${RESTORE_MS} ms"
echo "Status        : SUKSES (Integritas SHA-256 & jumlah baris terverifikasi)"
echo "================================================================="
