const fs = require('fs');
const path = require('path');

const webRoot = path.resolve(__dirname, '..');
const src = path.join(webRoot, 'node_modules', 'maplibre-gl', 'dist', 'maplibre-gl-worker.mjs');
const destDir = path.join(webRoot, 'public');
const dest = path.join(destDir, 'maplibre-gl-worker.mjs');

if (!fs.existsSync(src)) {
  console.warn('[sync-maplibre-worker] Source worker introuvable:', src);
  process.exit(0);
}

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

fs.copyFileSync(src, dest);
console.log('[sync-maplibre-worker] Worker MapLibre copié vers public/maplibre-gl-worker.mjs');

