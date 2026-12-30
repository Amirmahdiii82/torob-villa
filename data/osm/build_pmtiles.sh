#!/usr/bin/env bash
set -euo pipefail

# Builds a self-hosted Protomaps PMTiles vector archive for the Alborz / Kordan corridor
# so MapLibre GL JS renders at 60fps in Iran with zero external tile dependency.
#
# Requires: pmtiles CLI (https://github.com/protomaps/go-pmtiles)
# Bounding box: west=50.65, south=35.78, east=50.95, north=36.03

OUT_FILE="${1:-apps/web/public/maps/kordan-alborz.pmtiles}"
PLANET_BUILD="${PROTOMAPS_BUILD_URL:-https://build.protomaps.com/20261201.pmtiles}"

mkdir -p "$(dirname "$OUT_FILE")"

if ! command -v pmtiles >/dev/null 2>&1; then
  echo "pmtiles CLI not installed. Install via: brew install protomaps/tap/pmtiles" >&2
  exit 1
fi

pmtiles extract "$PLANET_BUILD" "$OUT_FILE" \
  --bbox=50.65,35.78,50.95,36.03 \
  --maxzoom=15

echo "Created self-hosted vector archive: $OUT_FILE ($(du -h "$OUT_FILE" | cut -f1))"
