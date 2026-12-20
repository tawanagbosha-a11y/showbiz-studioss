#!/bin/sh
# Production start.
# On Railway (or with RUN_MIGRATIONS=1) it first brings the database up to date and adds the default
# rates/settings if they're missing (safe to repeat: never overwrites your edits). Then it starts the
# site and refreshes every cached page, because hosts like Railway build without database access.
set -e
if [ -n "$RAILWAY_ENVIRONMENT" ] || [ "$RUN_MIGRATIONS" = "1" ]; then
  npx prisma migrate deploy
  npx prisma db seed
fi
# First studio login without a terminal: set ADMIN_EMAIL (and ADMIN_NAME) on the host. Until that
# account has finished setup, each start prints a one-time setup link in the logs.
if [ -n "$ADMIN_EMAIL" ]; then
  npx tsx scripts/create-admin.ts --if-needed "$ADMIN_EMAIL" ${ADMIN_NAME:+"$ADMIN_NAME"} || echo "[start] admin setup link not created (see above)"
fi
PORT="${PORT:-3000}"
STARTUP_REVALIDATE_TOKEN="$(node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("hex"))')"
export PORT STARTUP_REVALIDATE_TOKEN
node_modules/.bin/next start -p "$PORT" &
PID=$!
trap 'kill -TERM "$PID" 2>/dev/null' TERM INT
# Once it answers, refresh pages that were built with default content
( for i in $(seq 1 60); do
    if node -e "fetch('http://127.0.0.1:$PORT/api/revalidate',{method:'POST',headers:{authorization:'Bearer '+process.env.STARTUP_REVALIDATE_TOKEN}}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
      echo "[start] cached pages refreshed"; break
    fi
    sleep 1
  done ) &
wait "$PID" || true
wait "$PID" 2>/dev/null || true  # after a stop signal, let the server finish shutting down
