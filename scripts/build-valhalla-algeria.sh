#!/usr/bin/env bash
# ==============================================================================
# DOCTEURFLOTTE 2027 -- Compilation Graphe Routier Valhalla Algérie (Air-Gapped Ready)
# Source unique : https://download.geofabrik.de/africa/algeria-latest.osm.pbf
# Génère ./infra/valhalla_custom_files/{valhalla_tiles.tar, valhalla.json, elevation}
# ==============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${DATA_DIR:-$REPO_ROOT/data/osm}"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/infra/valhalla_custom_files}"
BUILD_ELEVATION="${BUILD_ELEVATION:-True}"
FORCE_REBUILD="${FORCE_REBUILD:-False}"

mkdir -p "$DATA_DIR" "$OUT_DIR"

PBF_FILE="$DATA_DIR/algeria-latest.osm.pbf"
if [ ! -f "$PBF_FILE" ] || [ "$FORCE_REBUILD" = "True" ]; then
  echo "[INFO] Téléchargement algeria-latest.osm.pbf (Geofabrik)..."
  curl -fsSL "https://download.geofabrik.de/africa/algeria-latest.osm.pbf" -o "$PBF_FILE"
  curl -fsSL "https://download.geofabrik.de/africa/algeria-latest.osm.pbf.md5" -o "$PBF_FILE.md5"
  (cd "$DATA_DIR" && md5sum -c algeria-latest.osm.pbf.md5)
fi

cp "$PBF_FILE" "$OUT_DIR/algeria-latest.osm.pbf"

echo "[INFO] Compilation du graphe Valhalla Algérie (BBox -8.7,18.9 -> 12.0,37.2, elevation=$BUILD_ELEVATION)..."
docker run --rm \
  -v "$OUT_DIR:/custom_files" \
  -e tile_urls="" \
  -e min_x="-8.7" \
  -e min_y="18.9" \
  -e max_x="12.0" \
  -e max_y="37.2" \
  -e build_tar="True" \
  -e build_admins="True" \
  -e build_time_zones="True" \
  -e build_elevation="$BUILD_ELEVATION" \
  -e use_tiles_ignore_pbf="False" \
  -e force_rebuild="True" \
  -e serve_tiles="False" \
  ghcr.io/gis-ops/docker-valhalla/valhalla:latest

(
  cd "$OUT_DIR"
  sha256sum valhalla_tiles.tar valhalla.json > valhalla-bundle.sha256
)

echo "[SUCCÈS] Bundle Valhalla Algérie prêt dans $OUT_DIR (copiable vers serveur air-gapped avec use_tiles_ignore_pbf=True)."

