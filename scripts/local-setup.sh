#!/usr/bin/env bash
# Runs the platform WITHOUT Docker for web/worker/realtime (still uses the mysql80 container on port 3307).
# Requires Node 22+ and a Redis on 6380 (e.g. `docker compose up -d redis`).
set -euo pipefail
cd "$(dirname "$0")/.."
export DATABASE_URL=${DATABASE_URL:-mysql://root:root@127.0.0.1:3307/medical}
export REDIS_URL=${REDIS_URL:-redis://127.0.0.1:6380}
export STORAGE_DIR=${STORAGE_DIR:-$PWD/.storage/private}
npm install
npm run db:migrate
npm run db:seed
echo "Start in three terminals: npm run dev | npm run dev:realtime | npm run dev:worker"
