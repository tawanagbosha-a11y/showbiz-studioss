#!/usr/bin/env bash
# Nightly backup: database (pg_dump, compressed) + uploaded files (storage/), with a checksum.
# Usage: scripts/backup.sh [backup-dir]   (default ./backups, git-ignored)
# Keeps the newest $BACKUP_KEEP sets (default 14). Copy the folder off the server too (see README).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && { set -a; . ./.env; set +a; }
: "${DATABASE_URL:?DATABASE_URL is not set}"
DB_URL="${DATABASE_URL%%\?*}"            # pg_dump doesn't understand ?schema=
OUT="${1:-backups}"; KEEP="${BACKUP_KEEP:-14}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"; DIR="$OUT/$STAMP"
mkdir -p "$DIR"
pg_dump --format=custom --no-owner --no-privileges --file "$DIR/db.dump" "$DB_URL"
STORAGE="${STORAGE_DIR:-storage}"
if [ -d "$STORAGE" ]; then tar -czf "$DIR/storage.tar.gz" -C "$(dirname "$STORAGE")" "$(basename "$STORAGE")"; fi
( cd "$DIR" && sha256sum * > SHA256SUMS )
echo "backup: $DIR ($(du -sh "$DIR" | cut -f1))"
# Retention: drop the oldest sets beyond $KEEP
ls -1d "$OUT"/*/ 2>/dev/null | sort | head -n -"$KEEP" | xargs -r rm -rf
