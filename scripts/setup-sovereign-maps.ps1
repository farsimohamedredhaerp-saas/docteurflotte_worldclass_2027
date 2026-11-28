<#
.SYNOPSIS
  Préparation et déploiement de la Cartographie Souveraine Algérie (PMTiles + Fonts + Sprites + RTL)
.DESCRIPTION
  Conforme à la Loi 18-07 (ANPDP) et Master Spec v2.0.
  Extrait algeria.pmtiles via Docker (protomaps/go-pmtiles ou planetiler depuis algeria-latest.osm.pbf),
  provisionne les polices, sprites et le plugin RTL arabe localement dans apps/web/public/maps.
#>

param(
    [string]$TargetDir = "$PSScriptRoot\..\apps\web\public\maps",
    [string]$DataDir = "$PSScriptRoot\..\data\osm",
    [ValidateSet("protomaps", "planetiler")]
    [string]$Engine = "protomaps",
    [int]$MaxZoom = 14,
    [string]$BuildDate = "",
    [switch]$Force
)

$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " DOCTEURFLOTTE 2027 -- Cartographie Souveraine Hors-Ligne " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

New-Item -ItemType Directory -Path $TargetDir, $DataDir -Force | Out-Null

# Note : MapLibre GL JS v6+ assure nativement le façonnage arabe/RTL sans plugin externe.

# 1. Polices & Sprites (v4 light/dark à la racine /sprites/)
$fontsDir = Join-Path $TargetDir "fonts"
$spritesDir = Join-Path $TargetDir "sprites"
$lightSprite = Join-Path $spritesDir "light.json"
if (-not (Test-Path $fontsDir) -or -not (Test-Path $lightSprite) -or $Force) {
    Write-Host "[INFO] Rapatriement des polices Noto Sans et sprites..." -ForegroundColor Cyan
    $tmpAssets = Join-Path ([System.IO.Path]::GetTempPath()) ("df_basemaps_assets_" + [guid]::NewGuid().ToString("N"))
    try {
        git clone --depth 1 https://github.com/protomaps/basemaps-assets.git $tmpAssets
        if (Test-Path $fontsDir) { Remove-Item $fontsDir -Recurse -Force }
        if (Test-Path $spritesDir) { Remove-Item $spritesDir -Recurse -Force }
        Copy-Item (Join-Path $tmpAssets "fonts") $fontsDir -Recurse -Force
        Copy-Item (Join-Path $tmpAssets "sprites\v4") $spritesDir -Recurse -Force
        Write-Host "[OK] Fonts et sprites installés dans $TargetDir." -ForegroundColor Green
    } finally {
        if (Test-Path $tmpAssets) { Remove-Item $tmpAssets -Recurse -Force -ErrorAction SilentlyContinue }
    }
}

# 3. Génération de algeria.pmtiles
$pmtilesFile = Join-Path $TargetDir "algeria.pmtiles"
if ((Test-Path $pmtilesFile) -and -not $Force) {
    $sizeMb = [math]::Round((Get-Item $pmtilesFile).Length / 1MB, 2)
    Write-Host "[OK] Fichier cartographique existant trouvé : $pmtilesFile ($sizeMb Mo). Utiliser -Force pour régénérer." -ForegroundColor Green
} else {
    $geojsonPath = Join-Path $DataDir "algeria.geojson"
    if (-not (Test-Path $geojsonPath) -or $Force) {
        Write-Host "[INFO] Téléchargement du polygone officiel Algérie (Geofabrik)..."
        Invoke-WebRequest -Uri "https://download.geofabrik.de/africa/algeria.geojson" -OutFile $geojsonPath
    }

    $absDataDir = (Resolve-Path $DataDir).Path
    $absTargetDir = (Resolve-Path $TargetDir).Path

    if ($Engine -eq "planetiler") {
        $pbfPath = Join-Path $DataDir "algeria-latest.osm.pbf"
        if (-not (Test-Path $pbfPath) -or $Force) {
            Write-Host "[INFO] Téléchargement de algeria-latest.osm.pbf (~288 Mo)..."
            Invoke-WebRequest -Uri "https://download.geofabrik.de/africa/algeria-latest.osm.pbf" -OutFile $pbfPath
        }
        Write-Host "[INFO] Compilation locale Planetiler..." -ForegroundColor Cyan
        docker run --rm `
            -e JAVA_TOOL_OPTIONS="-Xmx4g" `
            -v "${absDataDir}:/data:ro" `
            -v "${absTargetDir}:/out" `
            ghcr.io/onthegomap/planetiler:latest `
            --osm-path=/data/algeria-latest.osm.pbf `
            --output=/out/algeria.pmtiles `
            --maxzoom=$MaxZoom
    } else {
        if ([string]::IsNullOrWhiteSpace($BuildDate)) {
            Write-Host "[INFO] Résolution du dernier build Protomaps..."
            $builds = Invoke-RestMethod -Uri "https://build-metadata.protomaps.dev/builds.json"
            $latestKey = ($builds | Select-Object -Last 1).key
            if (-not $latestKey) {
                throw "Impossible de résoudre la date du build Protomaps. Fournissez -BuildDate YYYYMMDD."
            }
            $BuildDate = $latestKey -replace '\.pmtiles$', ''
        }

        Write-Host "[INFO] Extraction Algérie via Docker (build ${BuildDate}.pmtiles, maxzoom=$MaxZoom)..." -ForegroundColor Cyan
        docker run --rm `
            -v "${absDataDir}:/data:ro" `
            -v "${absTargetDir}:/out" `
            ghcr.io/protomaps/go-pmtiles:latest `
            extract "https://build.protomaps.com/${BuildDate}.pmtiles" /out/algeria.pmtiles `
            --region=/data/algeria.geojson `
            --maxzoom=$MaxZoom
    }

    $hash = (Get-FileHash -Path $pmtilesFile -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  algeria.pmtiles" | Set-Content -Path (Join-Path $TargetDir "algeria.pmtiles.sha256") -Encoding Ascii
    Write-Host "[SUCCÈS] algeria.pmtiles généré et scellé (SHA-256: $hash)." -ForegroundColor Green
}
