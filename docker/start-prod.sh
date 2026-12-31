#!/bin/sh
set -eu

# Start NestJS API on :3001 (snapshot-mode) and Next.js standalone on :3000
(
  cd /app/api
  export PORT=3001
  export HOST=0.0.0.0
  export SNAPSHOT_PATH=/app/data/snapshots/kordan_canonical.json
  export OSM_CORRIDOR_PATH=/app/data/osm/kordan_corridor_ways.geojson
  exec node dist/main.js
) &
API_PID=$!

(
  cd /app/web
  export PORT=3000
  export HOSTNAME=0.0.0.0
  exec node apps/web/server.js
) &
WEB_PID=$!

trap 'kill "$API_PID" "$WEB_PID" 2>/dev/null || true' INT TERM
wait "$API_PID" "$WEB_PID"
