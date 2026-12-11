#!/usr/bin/env bash
set -euo pipefail

cd /app

export DATABASE_URL="${DATABASE_URL:-file:/app/prisma/dev.db}"
export ML_SERVICE_URL="${ML_SERVICE_URL:-http://127.0.0.1:8001}"
export AUTH_SECRET="${AUTH_SECRET:-ktis-unsrat-production-secret-2026}"
export MPLBACKEND="${MPLBACKEND:-Agg}"
APP_PORT="${PORT:-7860}"

mkdir -p /app/prisma /app/storage/uploads /app/storage/generated /app/storage/templates

echo "[entrypoint] Syncing Prisma schema ($DATABASE_URL)..."
npx prisma db push --skip-generate

USER_COUNT=$(node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.count().then((c) => { console.log(c); return p.\$disconnect(); }).catch(() => { console.log(0); process.exit(0); });
")

if [ "${USER_COUNT:-0}" = "0" ]; then
  echo "[entrypoint] Empty database detected — seeding default accounts, KTIS template & dictionaries..."
  npx tsx prisma/seed.ts
else
  echo "[entrypoint] Database already initialized ($USER_COUNT users)."
fi

echo "[entrypoint] Starting Python ML & NLP FastAPI service on 127.0.0.1:8001..."
(
  cd /app/ml-service
  exec /app/ml-service/.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8001
) &
ML_PID=$!

cleanup() {
  echo "[entrypoint] Shutting down ML service (PID $ML_PID)..."
  kill "$ML_PID" 2>/dev/null || true
}
trap cleanup TERM INT EXIT

echo "[entrypoint] Waiting for Python ML /health..."
for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:8001/health >/dev/null 2>&1; then
    echo "[entrypoint] Python ML service ready!"
    break
  fi
  if ! kill -0 "$ML_PID" 2>/dev/null; then
    echo "[entrypoint] ERROR: Python ML service exited unexpectedly." >&2
    exit 1
  fi
  sleep 0.5
done

echo "[entrypoint] Starting Next.js web server on 0.0.0.0:${APP_PORT}..."
npx next start -H 0.0.0.0 -p "$APP_PORT" &
NEXT_PID=$!
wait "$NEXT_PID"
