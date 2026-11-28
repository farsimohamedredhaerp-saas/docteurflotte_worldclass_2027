import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { ALGERIA_MAJOR_CORRIDORS } from '../components/cockpit/MapLibreCorridorsMap';

describe('Cartographie Souveraine Algérie & Conformité Loi 18-07', () => {
  it('définit les 4 corridors stratégiques algériens avec coordonnées géographiques valides', () => {
    expect(ALGERIA_MAJOR_CORRIDORS.map((c) => c.code)).toEqual(['RN1', 'A1', 'RN3', 'RN6']);
    for (const corridor of ALGERIA_MAJOR_CORRIDORS) {
      expect(corridor.coordinates.length).toBeGreaterThanOrEqual(5);
      for (const [lon, lat] of corridor.coordinates) {
        expect(lat).toBeGreaterThanOrEqual(18.5);
        expect(lat).toBeLessThanOrEqual(37.6);
        expect(lon).toBeGreaterThanOrEqual(-9.0);
        expect(lon).toBeLessThanOrEqual(12.5);
      }
    }
  });

  it('exclut /maps/ du cache Service Worker et du middleware auth pour préserver les requêtes Byte-Range 206 de PMTiles', () => {
    const swPath = path.resolve(__dirname, '../../public/sw.js');
    const swContent = fs.readFileSync(swPath, 'utf8');
    expect(swContent).toContain("url.pathname.startsWith('/maps/')");

    const mwPath = path.resolve(__dirname, '../middleware.ts');
    const mwContent = fs.readFileSync(mwPath, 'utf8');
    expect(mwContent).toContain("pathname.startsWith('/maps/')");
    expect(mwContent).toContain('/maplibre-gl-worker.mjs');
  });

  it('configure FleetMap sur PMTILES par défaut et bloque les serveurs OSM externes en mode souverain', () => {
    const fleetMapPath = path.resolve(__dirname, '../components/live-cockpit/FleetMap.tsx');
    const content = fs.readFileSync(fleetMapPath, 'utf8');
    expect(content).toContain("useState<'SOVEREIGN_LOCAL' | 'OSM_TILES' | 'PMTILES'>('PMTILES')");
    expect(content).toContain('if (!allowExternalTiles) return \'\';');
  });

  it('utilise MapLibre GL JS v6 + PMTiles avec worker local et attribution ODbL conforme dans SovereignMapLibre', () => {
    const sovereignMapPath = path.resolve(__dirname, '../components/live-cockpit/SovereignMapLibre.tsx');
    const content = fs.readFileSync(sovereignMapPath, 'utf8');
    expect(content).not.toContain('webpackIgnore');
    expect(content).toContain('OpenStreetMap contributors (ODbL)');
    expect(content).toContain("Range: 'bytes=0-63'");
    expect(content).toContain('setWorkerUrl(');
    expect(content).toContain('/maplibre-gl-worker.mjs');
  });
});

