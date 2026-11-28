#!/usr/bin/env bash
# ==============================================================================
# DOCTEURFLOTTE 2027 -- Déploiement Cartographie Souveraine Algérie (PMTiles)
# Conforme Loi 18-07 (ANPDP) & Master Spec v2.0
# Source unique OSM : Geofabrik Algeria (.osm.pbf + .geojson) / Protomaps
# Usage:
#   ./scripts/setup-sovereign-maps.sh [/chemin/vers/maps] [--engine=protomaps|planetiler] [--maxzoom=14] [--force]
# ==============================================================================

set -euo pipefail

TARGET_DIR="/var/www/maps"
ENGINE="${ENGINE:-protomaps}"
MAX_ZOOM="${MAX_ZOOM:-14}"
BUILD_DATE="${BUILD_DATE:-}"
DATA_DIR="${DATA_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/data/osm}"
FORCE="false"
BBOX="-8.7,18.9,12.0,37.2"

for arg in "$@"; do
  case "$arg" in
    --engine=*) ENGINE="${arg#*=}" ;;
    --maxzoom=*) MAX_ZOOM="${arg#*=}" ;;
    --build-date=*) BUILD_DATE="${arg#*=}" ;;
    --data-dir=*) DATA_DIR="${arg#*=}" ;;
    --force) FORCE="true" ;;
    *)
      if [[ "$arg" != --* ]]; then
        TARGET_DIR="$arg"
      fi
      ;;
  esac
done

echo "=== DOCTEURFLOTTE : Déploiement Cartographie Souveraine Algérie (engine=${ENGINE}, maxzoom=${MAX_ZOOM}) ==="
mkdir -p "$TARGET_DIR" "$DATA_DIR"

PMTILES_DEST="$TARGET_DIR/algeria.pmtiles"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# Note : MapLibre GL JS v6+ inclut nativement le façonnage arabe/RTL (aucun plugin CDN requis).

# 1. Polices (Latin, Arabe, Tifinagh) & Sprites (light/dark à la racine /sprites/)
if [ ! -d "$TARGET_DIR/fonts" ] || [ ! -f "$TARGET_DIR/sprites/light.json" ] || [ "$FORCE" = "true" ]; then
  echo "[INFO] Rapatriement des polices Noto Sans (Latin/Arabe) et sprites..."
  git clone --depth 1 https://github.com/protomaps/basemaps-assets.git "$TMP_DIR/assets"
  rm -rf "$TARGET_DIR/fonts" "$TARGET_DIR/sprites"
  cp -r "$TMP_DIR/assets/fonts" "$TARGET_DIR/fonts"
  cp -r "$TMP_DIR/assets/sprites/v4" "$TARGET_DIR/sprites"
fi

# 3. Génération algeria.pmtiles
if [ -f "$PMTILES_DEST" ] && [ "$FORCE" != "true" ]; then
  SIZE_MB=$(du -m "$PMTILES_DEST" | cut -f1)
  echo "[OK] Fichier algeria.pmtiles déjà présent (${SIZE_MB} Mo). Utiliser --force pour régénérer."
else
  if [ ! -f "$DATA_DIR/algeria.geojson" ] || [ "$FORCE" = "true" ]; then
    echo "[INFO] Téléchargement du polygone officiel Algérie (Geofabrik)..."
    curl -fsSL "https://download.geofabrik.de/africa/algeria.geojson" -o "$DATA_DIR/algeria.geojson"
  fi

  if [ "$ENGINE" = "planetiler" ]; then
    echo "[INFO] Mode Planetiler 100% local depuis algeria-latest.osm.pbf..."
    if [ ! -f "$DATA_DIR/algeria-latest.osm.pbf" ] || [ "$FORCE" = "true" ]; then
      curl -fsSL "https://download.geofabrik.de/africa/algeria-latest.osm.pbf" -o "$DATA_DIR/algeria-latest.osm.pbf"
      curl -fsSL "https://download.geofabrik.de/africa/algeria-latest.osm.pbf.md5" -o "$DATA_DIR/algeria-latest.osm.pbf.md5"
      (cd "$DATA_DIR" && md5sum -c algeria-latest.osm.pbf.md5)
    fi
    docker run --rm \
      -e JAVA_TOOL_OPTIONS="-Xmx4g" \
      -v "$DATA_DIR:/data:ro" \
      -v "$TARGET_DIR:/out" \
      ghcr.io/onthegomap/planetiler:latest \
      --osm-path=/data/algeria-latest.osm.pbf \
      --output=/out/algeria.pmtiles \
      --maxzoom="$MAX_ZOOM"
  else
    if [ -z "$BUILD_DATE" ]; then
      echo "[INFO] Résolution du dernier build Protomaps..."
      BUILD_DATE=$(curl -fsSL "https://build-metadata.protomaps.dev/builds.json" \
        | grep -oE '"key":"[0-9]{8}\.pmtiles"' | tail -n 1 | grep -oE '[0-9]{8}' || true)
      if [ -z "$BUILD_DATE" ]; then
        echo "[ERREUR] Impossible de résoudre la date du build Protomaps automatiquement. Passez --build-date=YYYYMMDD." >&2
        exit 1
      fi
    fi

    ARCH="Linux_x86_64"
    [ "$(uname -m)" = "aarch64" ] && ARCH="Linux_arm64"
    echo "[INFO] Téléchargement de go-pmtiles ($ARCH)..."
    curl -fsSL "https://github.com/protomaps/go-pmtiles/releases/latest/download/go-pmtiles_${ARCH}.tar.gz" -o "$TMP_DIR/pmtiles.tar.gz"
    tar -xzf "$TMP_DIR/pmtiles.tar.gz" -C "$TMP_DIR"

    echo "[INFO] Extraction souveraine Algérie depuis build ${BUILD_DATE}.pmtiles (--region=algeria.geojson)..."
    "$TMP_DIR/pmtiles" extract "https://build.protomaps.com/${BUILD_DATE}.pmtiles" "$PMTILES_DEST" \
      --region="$DATA_DIR/algeria.geojson" \
      --maxzoom="$MAX_ZOOM" || \
    "$TMP_DIR/pmtiles" extract "https://build.protomaps.com/${BUILD_DATE}.pmtiles" "$PMTILES_DEST" \
      --bbox="$BBOX" \
      --maxzoom="$MAX_ZOOM"
  fi
fi

(cd "$TARGET_DIR" && sha256sum algeria.pmtiles > algeria.pmtiles.sha256)
chmod -R 755 "$TARGET_DIR"
echo "[SUCCÈS] Cartographie souveraine 100% hors-ligne opérationnelle dans $TARGET_DIR !"
