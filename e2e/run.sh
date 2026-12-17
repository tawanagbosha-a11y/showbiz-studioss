#!/usr/bin/env bash
# Full end-to-end run on this machine: builds the app, starts it with a mock Paynow, walks a
# visitor all the way to a paid project, then removes everything it created.
# Needs: PostgreSQL running with DATABASE_URL in .env, and Playwright's Chromium.
# Usage: npm run e2e        (E2E_SKIP_BUILD=1 to reuse the last build)
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
PORT="${E2E_PORT:-3100}"; MOCK_PORT="${MOCK_PORT:-3999}"; KEY="e2e-paynow-key"
export APP_URL="http://localhost:$PORT" RESEND_API_KEY="" CLAMAV_HOST="" ALERT_WEBHOOK_URL="" \
  PAYNOW_INTEGRATION_ID=1234 PAYNOW_INTEGRATION_KEY="$KEY" PAYNOW_BASE_URL="http://localhost:$MOCK_PORT" \
  PAYNOW_AUTH_EMAIL="e2e@example.com" E2E_BASE="http://localhost:$PORT" E2E_LOG="e2e/.server.log"
if [ "${E2E_SKIP_BUILD:-0}" != "1" ]; then npm run build >/dev/null; fi

PIDS=()
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; node e2e/clean.mjs || true; }
trap cleanup EXIT

node e2e/clean.mjs >/dev/null
MOCK_KEY="$KEY" MOCK_PORT="$MOCK_PORT" node e2e/mock-paynow.mjs > e2e/.mock.log 2>&1 & PIDS+=($!)
node_modules/.bin/next start -p "$PORT" > "$E2E_LOG" 2>&1 & PIDS+=($!)
for i in $(seq 1 60); do curl -fs "http://localhost:$PORT/api/health" >/dev/null 2>&1 && break; sleep 1; done

LINK=$(npm run -s admin:create -- e2e-admin@example.com "E2E Admin" 2>&1 | grep -o 'http[^ ]*setup?token=[A-Za-z0-9_-]*' | head -1)
node e2e/visitor-to-paid.mjs "$LINK"
