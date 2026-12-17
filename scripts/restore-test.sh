#!/usr/bin/env bash
# Proves a backup can be restored: loads it into a throwaway database and compares row counts
# with the live one. Never touches the live database.
# Usage: scripts/restore-test.sh [backup-set-dir]   (default: newest in ./backups)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && { set -a; . ./.env; set +a; }
DB_URL="${DATABASE_URL%%\?*}"
SET="${1:-$(ls -1d backups/*/ | sort | tail -1)}"; SET="${SET%/}"
( cd "$SET" && sha256sum -c --quiet SHA256SUMS ) && echo "checksums OK: $SET"
TMP="restore_test_$(date +%s)"
BASE="${DB_URL%/*}"
psql -q "$DB_URL" -c "CREATE DATABASE $TMP" >/dev/null
trap 'psql -q "$DB_URL" -c "DROP DATABASE IF EXISTS $TMP" >/dev/null' EXIT
pg_restore --no-owner --no-privileges --dbname "$BASE/$TMP" "$SET/db.dump"
COUNTS="SELECT string_agg(t || '=' || n, ' ' ORDER BY t) FROM (
  SELECT 'users' t, count(*) n FROM users UNION ALL SELECT 'clients', count(*) FROM clients UNION ALL
  SELECT 'quotes', count(*) FROM quotes UNION ALL SELECT 'projects', count(*) FROM projects UNION ALL
  SELECT 'invoices', count(*) FROM invoices UNION ALL SELECT 'payments', count(*) FROM payments UNION ALL
  SELECT 'files', count(*) FROM files UNION ALL SELECT 'rates', count(*) FROM rates) x"
LIVE=$(psql -tA "$DB_URL" -c "$COUNTS"); RESTORED=$(psql -tA "$BASE/$TMP" -c "$COUNTS")
echo "live:     $LIVE"; echo "restored: $RESTORED"
if [ -f "$SET/storage.tar.gz" ]; then echo "storage archive: $(tar -tzf "$SET/storage.tar.gz" | grep -vc '/$') files, readable"; fi
[ "$LIVE" = "$RESTORED" ] && echo "RESTORE TEST PASSED" || { echo "RESTORE TEST: counts differ (fine if the site changed since the backup)"; exit 1; }
