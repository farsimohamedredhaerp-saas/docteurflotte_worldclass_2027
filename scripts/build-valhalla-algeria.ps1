<#
.SYNOPSIS
  Compilation du graphe routier Valhalla Algérie pour déploiement local & air-gapped.
.DESCRIPTION
  Télécharge algeria-latest.osm.pbf depuis Geofabrik, compile valhalla_tiles.tar + admins + fuseaux + élévation
  dans infra/valhalla_custom_files via ghcr.io/gis-ops/docker-valhalla/valhalla:latest.
#>

param(
    [string]$DataDir = "$PSScriptRoot\..\data\osm",
    [string]$OutDir = "$PSScriptRoot\..\infra\valhalla_custom_files",
    [bool]$BuildElevation = $true,
    [switch]$ForceRebuild
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

New-Item -ItemType Directory -Path $DataDir, $OutDir -Force | Out-Null

$pbfFile = Join-Path $DataDir "algeria-latest.osm.pbf"
if (-not (Test-Path $pbfFile) -or $ForceRebuild) {
    Write-Host "[INFO] Téléchargement algeria-latest.osm.pbf..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri "https://download.geofabrik.de/africa/algeria-latest.osm.pbf" -OutFile $pbfFile
}

Copy-Item $pbfFile (Join-Path $OutDir "algeria-latest.osm.pbf") -Force
$absOut = (Resolve-Path $OutDir).Path
$elevStr = if ($BuildElevation) { "True" } else { "False" }

Write-Host "[INFO] Compilation du graphe Valhalla Algérie (elevation=$elevStr)..." -ForegroundColor Cyan
docker run --rm `
    -v "${absOut}:/custom_files" `
    -e tile_urls="" `
    -e min_x="-8.7" `
    -e min_y="18.9" `
    -e max_x="12.0" `
    -e max_y="37.2" `
    -e build_tar="True" `
    -e build_admins="True" `
    -e build_time_zones="True" `
    -e build_elevation="$elevStr" `
    -e use_tiles_ignore_pbf="False" `
    -e force_rebuild="True" `
    -e serve_tiles="False" `
    ghcr.io/gis-ops/docker-valhalla/valhalla:latest

$hashes = @("valhalla_tiles.tar", "valhalla.json") | ForEach-Object {
    $p = Join-Path $OutDir $_
    if (Test-Path $p) {
        $h = (Get-FileHash -Path $p -Algorithm SHA256).Hash.ToLowerInvariant()
        "$h  $_"
    }
}
$hashes | Set-Content -Path (Join-Path $OutDir "valhalla-bundle.sha256") -Encoding Ascii
Write-Host "[SUCCÈS] Bundle Valhalla prêt dans $OutDir." -ForegroundColor Green

