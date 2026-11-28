'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { VehicleTelemetryState, GeofenceZone } from './types';
import {
  IconCrosshair,
  IconLayers,
  IconMoon,
  IconSun,
  IconMountain,
  IconGlobe,
} from '../navigation/TechIcons';
import {
  SovereignMapLibre,
  type CorridorGeoOverlay,
  type SovereignMapLibreHandle,
} from './SovereignMapLibre';
import { useTheme } from '../../context/ThemeContext';
import { useSystemMemory } from '../../hooks/useSystemMemory';
import { useI18n } from '../../lib/i18n';

const LegacyVectorFleetMap = dynamic(
  () => import('./LegacyVectorFleetMap').then((m) => m.LegacyVectorFleetMap),
  { ssr: false },
);

interface FleetMapProps {
  vehicles: VehicleTelemetryState[];
  selectedVehicle?: VehicleTelemetryState;
  onSelectVehicle: (id: string) => void;
  geofences: GeofenceZone[];
}

export const MERCATOR_MAX_LAT = 85.05112878;
export const MIN_ZOOM = 4.5;
export const MAX_ZOOM = 19.0;

const ALGERIA_CORRIDOR_OVERLAYS: CorridorGeoOverlay[] = [
  {
    id: 'corridor-a1',
    code: 'A1',
    name: 'A1 Autoroute Est-Ouest',
    color: '#2563EB',
    coordinates: [
      [-1.31, 34.88],
      [-0.63, 35.70],
      [1.33, 36.16],
      [3.05, 36.75],
      [5.41, 36.19],
      [6.61, 36.36],
      [7.76, 36.90],
      [8.44, 36.88],
    ],
  },
  {
    id: 'corridor-rn1',
    code: 'RN1',
    name: 'RN1 La Trans-Saharienne',
    color: '#0EA5E9',
    coordinates: [
      [3.05, 36.75],
      [2.83, 36.47],
      [3.25, 34.67],
      [3.67, 32.49],
      [2.47, 27.20],
      [5.52, 22.79],
      [5.71, 18.96],
    ],
  },
  {
    id: 'corridor-rn3',
    code: 'RN3',
    name: 'RN3 Axe Pétrolier Hassi Messaoud & Djanet',
    color: '#F59E0B',
    coordinates: [
      [6.61, 36.36],
      [5.73, 34.85],
      [5.33, 31.95],
      [6.07, 31.68],
      [9.60, 28.05],
      [9.48, 24.55],
    ],
  },
  {
    id: 'corridor-rn50',
    code: 'RN50',
    name: 'RN50 Axe Minier Gara Djebilet - Tindouf',
    color: '#8B5CF6',
    coordinates: [
      [-2.22, 31.62],
      [-3.25, 29.41],
      [-8.14, 27.67],
      [-7.15, 26.88],
    ],
  },
];

const FleetMemoryPill = React.memo(function FleetMemoryPill({ isLight }: { isLight: boolean }) {
  const memory = useSystemMemory(15000);
  if (memory.systemRam.totalGb === 0 && !memory.browserHeap) return null;

  return (
    <div
      title={`RAM Système: ${memory.systemRam.usedGb} Go / ${memory.systemRam.totalGb} Go (${memory.systemRam.pct}%)${memory.browserHeap ? ` | Heap JS: ${memory.browserHeap.usedMb} Mo` : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '1px 6px',
        borderRadius: '3px',
        fontSize: '9px',
        fontWeight: 700,
        background: memory.systemRam.isSaturated
          ? isLight
            ? '#FEE2E2'
            : 'rgba(239, 68, 68, 0.2)'
          : memory.systemRam.status === 'WARNING'
            ? isLight
              ? '#FEF3C7'
              : 'rgba(245, 158, 11, 0.2)'
            : isLight
              ? '#ECFDF5'
              : 'rgba(16, 185, 129, 0.15)',
        color: memory.systemRam.isSaturated
          ? '#EF4444'
          : memory.systemRam.status === 'WARNING'
            ? '#F59E0B'
            : '#10B981',
        border: `1px solid ${
          memory.systemRam.isSaturated
            ? 'rgba(239, 68, 68, 0.4)'
            : memory.systemRam.status === 'WARNING'
              ? 'rgba(245, 158, 11, 0.4)'
              : 'rgba(16, 185, 129, 0.3)'
        }`,
        cursor: 'help',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: 'currentColor',
        }}
      />
      <span>
        RAM: {memory.systemRam.pct}%{memory.systemRam.isSaturated ? ' [SATURÉE]' : ''}
      </span>
      {memory.browserHeap && (
        <span style={{ borderLeft: '1px solid currentColor', paddingLeft: '4px', opacity: 0.85 }}>
          JS: {memory.browserHeap.usedMb} Mo
        </span>
      )}
    </div>
  );
});

export function FleetMap({
  vehicles,
  selectedVehicle,
  onSelectVehicle,
  geofences,
}: FleetMapProps) {
  const mapLibreRef = useRef<SovereignMapLibreHandle>(null);
  const cursorCoordsRef = useRef<HTMLSpanElement>(null);

  const { theme } = useTheme();
  const { locale } = useI18n();
  const isLight = theme === 'light';

  const [centerLat, setCenterLat] = useState(34.5);
  const [centerLng, setCenterLng] = useState(3.0);
  const [zoom, setZoom] = useState(5.8);
  const [followVehicle, setFollowVehicle] = useState(false);

  const [showGeofences, setShowGeofences] = useState(true);
  const [showBreadcrumbs, setShowBreadcrumbs] = useState(true);
  const [showCorridors, setShowCorridors] = useState(true);
  const [showHubs, setShowHubs] = useState(true);
  const [tileCount, setTileCount] = useState(0);

  const [mapTileLayer, setMapTileLayer] = useState<'OSM_DARK' | 'OSM_LIGHT' | 'SATELLITE' | 'RELIEF_TOPO'>(() =>
    theme === 'light' ? 'OSM_LIGHT' : 'OSM_DARK',
  );
  const allowExternalTiles =
    process.env.NEXT_PUBLIC_SOVEREIGN_OFFLINE_ONLY === 'false' ||
    Boolean(process.env.NEXT_PUBLIC_OSM_TILE_SERVER_URL);
  const [mapEngine, setMapEngine] = useState<'SOVEREIGN_LOCAL' | 'OSM_TILES' | 'PMTILES'>('PMTILES');

  const isOsmActive = mapEngine === 'OSM_TILES';

  const getTileUrl = useCallback(
    (x: number, y: number, z: number, layer: 'OSM_DARK' | 'OSM_LIGHT' | 'SATELLITE' | 'RELIEF_TOPO') => {
      if (!allowExternalTiles) return '';
      switch (layer) {
        case 'SATELLITE':
          return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
        case 'RELIEF_TOPO': {
          const subdomains = ['a', 'b', 'c'];
          const s = subdomains[(x + y) % subdomains.length];
          return `https://${s}.tile.opentopomap.org/${z}/${x}/${y}.png`;
        }
        case 'OSM_LIGHT':
        case 'OSM_DARK':
        default: {
          const template =
            process.env.NEXT_PUBLIC_OSM_TILE_SERVER_URL ||
            'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
          const subdomains = ['a', 'b', 'c'];
          const s = subdomains[(x + y) % subdomains.length];
          return template
            .replace('{s}', s)
            .replace('{z}', String(z))
            .replace('{x}', String(x))
            .replace('{y}', String(y));
        }
      }
    },
    [allowExternalTiles],
  );

  const handleFallbackRequested = useCallback((target?: 'SOVEREIGN_LOCAL' | 'OSM_TILES') => {
    setMapEngine(target || 'SOVEREIGN_LOCAL');
  }, []);

  const handleZoomChange = useCallback((nextZoom: number) => {
    setZoom(nextZoom);
  }, []);

  const handleZoomIn = () => {
    setFollowVehicle(false);
    if (mapEngine === 'PMTILES') {
      mapLibreRef.current?.zoomIn();
    } else {
      setZoom((z) => Math.min(MAX_ZOOM, z + 0.5));
    }
  };

  const handleZoomOut = () => {
    setFollowVehicle(false);
    if (mapEngine === 'PMTILES') {
      mapLibreRef.current?.zoomOut();
    } else {
      setZoom((z) => Math.max(MIN_ZOOM, z - 0.5));
    }
  };

  const handleRecenterAlgeria = () => {
    setFollowVehicle(false);
    if (mapEngine === 'PMTILES') {
      mapLibreRef.current?.recenterAlgeria();
    } else {
      setCenterLat(34.5);
      setCenterLng(3.0);
      setZoom(5.8);
    }
  };

  const corridorOverlays = useMemo(() => ALGERIA_CORRIDOR_OVERLAYS, []);

  return (
    <div
      role="region"
      aria-label="Console cartographique temps réel de la flotte"
      suppressHydrationWarning
      style={{
        position: 'relative',
        flex: 1,
        width: '100%',
        height: '100%',
        minHeight: 0,
        background: isLight ? '#F1F5F9' : '#090D16',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      {mapEngine === 'PMTILES' ? (
        <SovereignMapLibre
          ref={mapLibreRef}
          vehicles={vehicles}
          selectedVehicle={selectedVehicle}
          onSelectVehicle={onSelectVehicle}
          geofences={geofences}
          corridors={corridorOverlays}
          showGeofences={showGeofences}
          showCorridors={showCorridors}
          showBreadcrumbs={showBreadcrumbs}
          followVehicle={followVehicle}
          showStatusBadge={false}
          onZoomChange={handleZoomChange}
          onFallbackRequested={handleFallbackRequested}
        />
      ) : (
        <LegacyVectorFleetMap
          vehicles={vehicles}
          selectedVehicle={selectedVehicle}
          onSelectVehicle={onSelectVehicle}
          geofences={geofences}
          isOsmActive={isOsmActive}
          mapTileLayer={mapTileLayer}
          getTileUrl={getTileUrl}
          zoom={zoom}
          setZoom={setZoom}
          centerLat={centerLat}
          setCenterLat={setCenterLat}
          centerLng={centerLng}
          setCenterLng={setCenterLng}
          followVehicle={followVehicle}
          setFollowVehicle={setFollowVehicle}
          showGeofences={showGeofences}
          showBreadcrumbs={showBreadcrumbs}
          showCorridors={showCorridors}
          showHubs={showHubs}
          isLight={isLight}
          locale={locale}
          cursorCoordsRef={cursorCoordsRef}
          onTileCountChange={setTileCount}
        />
      )}

      {/* Badge statut de souveraineté cartographique (Haut-Gauche) */}
      <div
        style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          zIndex: 40,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(9, 13, 22, 0.94)',
          border: `1px solid ${
            mapEngine === 'SOVEREIGN_LOCAL' ? '#10B981' : isLight ? '#CBD5E1' : '#334155'
          }`,
          borderRadius: '4px',
          padding: '6px 12px',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '11px',
          boxShadow: isLight ? '0 2px 8px rgba(0, 0, 0, 0.08)' : '0 4px 12px rgba(0, 0, 0, 0.4)',
        }}
      >
        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor:
              mapEngine === 'SOVEREIGN_LOCAL'
                ? '#10B981'
                : mapEngine === 'OSM_TILES'
                  ? '#38BDF8'
                  : '#A78BFA',
          }}
        />
        <span style={{ fontWeight: 700, color: isLight ? '#0F172A' : '#F8FAFC' }}>
          {mapEngine === 'SOVEREIGN_LOCAL'
            ? locale === 'ar'
              ? '100% سيادي (بدون إنترنت)'
              : locale === 'en'
                ? '100% SOVEREIGN (OFFLINE)'
                : '100% SOUVERAIN (HORS-LIGNE)'
            : mapEngine === 'OSM_TILES'
              ? locale === 'ar'
                ? 'أوبن ستريت ماب (متصل)'
                : locale === 'en'
                  ? 'OPENSTREETMAP (ONLINE)'
                  : 'OPENSTREETMAP (CONNECTÉ)'
              : locale === 'ar'
                ? 'مابلبر PMTILES دون اتصال'
                : locale === 'en'
                  ? 'MAPLIBRE PMTILES OFFLINE'
                  : 'MAPLIBRE PMTILES LOCAL'}
        </span>
        <span style={{ color: isLight ? '#94A3B8' : '#475569' }}>•</span>
        <span
          style={{
            color:
              mapEngine === 'SOVEREIGN_LOCAL'
                ? isLight
                  ? '#065F46'
                  : '#A7F3D0'
                : isLight
                  ? '#475569'
                  : '#94A3B8',
            fontSize: '10px',
          }}
        >
          {mapEngine === 'SOVEREIGN_LOCAL'
            ? '0 Requête • Loi 18-07'
            : mapEngine === 'OSM_TILES'
              ? 'Tuiles OpenStreetMap'
              : 'Byte-Range 206 Local'}
        </span>

        <button
          type="button"
          onClick={() => setMapEngine(mapEngine === 'PMTILES' ? 'SOVEREIGN_LOCAL' : 'PMTILES')}
          style={{
            marginLeft: '6px',
            padding: '2px 8px',
            borderRadius: '3px',
            fontSize: '10px',
            fontWeight: 700,
            cursor: 'pointer',
            border: `1px solid ${isLight ? '#CBD5E1' : '#475569'}`,
            background: isLight ? '#F1F5F9' : '#1E293B',
            color: isLight ? '#2563EB' : '#38BDF8',
          }}
        >
          {mapEngine === 'PMTILES' ? '⇄ Souverain Léger' : '⇄ PMTiles Local'}
        </button>
      </div>

      {/* Contrôles flottants navigation (Haut-Droit) */}
      <div
        style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          zIndex: 40,
        }}
      >
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoomer (+)"
          aria-label="Zoomer sur la carte (+)"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '4px',
            background: isLight ? '#FFFFFF' : '#111827',
            border: `1px solid ${isLight ? '#CBD5E1' : '#334155'}`,
            color: isLight ? '#0F172A' : '#F8FAFC',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '17px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          +
        </button>

        <button
          type="button"
          onClick={handleZoomOut}
          title="Dézoomer (-)"
          aria-label="Dézoomer sur la carte (-)"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '4px',
            background: isLight ? '#FFFFFF' : '#111827',
            border: `1px solid ${isLight ? '#CBD5E1' : '#334155'}`,
            color: isLight ? '#0F172A' : '#F8FAFC',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '17px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          -
        </button>

        <button
          type="button"
          onClick={() => setFollowVehicle((prev) => !prev)}
          title={followVehicle ? 'Suivi caméra verrouillé sur véhicule' : 'Activer le suivi caméra'}
          aria-label="Basculer le suivi caméra"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '4px',
            background:
              followVehicle && selectedVehicle
                ? isLight
                  ? '#DBEAFE'
                  : '#1E3A8A'
                : isLight
                  ? '#FFFFFF'
                  : '#111827',
            border: `1px solid ${
              followVehicle && selectedVehicle ? '#3B82F6' : isLight ? '#CBD5E1' : '#334155'
            }`,
            color:
              followVehicle && selectedVehicle
                ? isLight
                  ? '#1D4ED8'
                  : '#93C5FD'
                : isLight
                  ? '#64748B'
                  : '#94A3B8',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <IconCrosshair size={15} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={handleRecenterAlgeria}
          title="Recentrer sur l'Algérie"
          aria-label="Recentrer sur le territoire national"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '4px',
            background: isLight ? '#FFFFFF' : '#111827',
            border: `1px solid ${isLight ? '#CBD5E1' : '#334155'}`,
            color: isLight ? '#2563EB' : '#38BDF8',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          DZ
        </button>
      </div>

      {/* Barre flottante bas (Calques + Télémétrie) */}
      <div
        suppressHydrationWarning
        style={{
          position: 'absolute',
          bottom: '8px',
          left: '12px',
          right: mapEngine === 'PMTILES' ? '56px' : '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          zIndex: 40,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            alignSelf: 'flex-start',
            maxWidth: '100%',
            background: isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(17, 24, 39, 0.94)',
            border: `1px solid ${isLight ? '#CBD5E1' : '#334155'}`,
            borderRadius: '4px',
            padding: '4px 8px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '11px',
            color: isLight ? '#334155' : '#CBD5E1',
            pointerEvents: 'auto',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              color: '#64748B',
              borderRight: `1px solid ${isLight ? '#CBD5E1' : '#334155'}`,
              paddingRight: '8px',
              flexShrink: 0,
            }}
          >
            <IconLayers size={13} />
            <span style={{ fontSize: '10px', textTransform: 'uppercase' }}>CALQUES</span>
          </div>

          <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
            {allowExternalTiles && (
              <button
                type="button"
                onClick={() => setMapEngine('OSM_TILES')}
                style={{
                  padding: '3px 8px',
                  borderRadius: '3px',
                  border: `1px solid ${mapEngine === 'OSM_TILES' ? '#38BDF8' : isLight ? '#CBD5E1' : '#334155'}`,
                  background:
                    mapEngine === 'OSM_TILES'
                      ? isLight
                        ? '#E0F2FE'
                        : '#0C4A6E'
                      : isLight
                        ? '#F1F5F9'
                        : '#111827',
                  color:
                    mapEngine === 'OSM_TILES'
                      ? isLight
                        ? '#0369A1'
                        : '#BAE6FD'
                      : isLight
                        ? '#475569'
                        : '#94A3B8',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: '10px',
                }}
              >
                OpenStreetMap (OSM)
              </button>
            )}

            <button
              type="button"
              onClick={() => setMapEngine('SOVEREIGN_LOCAL')}
              style={{
                padding: '3px 8px',
                borderRadius: '3px',
                border: `1px solid ${mapEngine === 'SOVEREIGN_LOCAL' ? '#10B981' : isLight ? '#CBD5E1' : '#334155'}`,
                background:
                  mapEngine === 'SOVEREIGN_LOCAL'
                    ? isLight
                      ? '#ECFDF5'
                      : '#064E3B'
                    : isLight
                      ? '#F1F5F9'
                      : '#111827',
                color:
                  mapEngine === 'SOVEREIGN_LOCAL'
                    ? isLight
                      ? '#065F46'
                      : '#A7F3D0'
                    : isLight
                      ? '#475569'
                      : '#94A3B8',
                fontWeight: 700,
                cursor: 'pointer',
                fontSize: '10px',
              }}
            >
              100% Souverain Local
            </button>

            <button
              type="button"
              onClick={() => setMapEngine('PMTILES')}
              style={{
                padding: '3px 8px',
                borderRadius: '3px',
                border: `1px solid ${mapEngine === 'PMTILES' ? '#8B5CF6' : isLight ? '#CBD5E1' : '#334155'}`,
                background:
                  mapEngine === 'PMTILES'
                    ? isLight
                      ? '#EDE9FE'
                      : '#4C1D95'
                    : isLight
                      ? '#F1F5F9'
                      : '#111827',
                color:
                  mapEngine === 'PMTILES'
                    ? isLight
                      ? '#6D28D9'
                      : '#DDD6FE'
                    : isLight
                      ? '#475569'
                      : '#94A3B8',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '10px',
              }}
            >
              PMTiles Local
            </button>
          </div>

          {mapEngine === 'OSM_TILES' && (
            <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setMapTileLayer('OSM_DARK')}
                style={{
                  padding: '3px 7px',
                  borderRadius: '3px',
                  border: `1px solid ${mapTileLayer === 'OSM_DARK' ? '#38BDF8' : isLight ? '#CBD5E1' : '#334155'}`,
                  background: isLight ? '#F1F5F9' : '#111827',
                  color: isLight ? '#334155' : '#CBD5E1',
                  fontSize: '10px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <IconMoon size={11} /> Nuit
              </button>
              <button
                type="button"
                onClick={() => setMapTileLayer('OSM_LIGHT')}
                style={{
                  padding: '3px 7px',
                  borderRadius: '3px',
                  border: `1px solid ${mapTileLayer === 'OSM_LIGHT' ? '#38BDF8' : isLight ? '#CBD5E1' : '#334155'}`,
                  background: isLight ? '#F1F5F9' : '#111827',
                  color: isLight ? '#334155' : '#CBD5E1',
                  fontSize: '10px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <IconSun size={11} /> Rues
              </button>
              <button
                type="button"
                onClick={() => setMapTileLayer('SATELLITE')}
                style={{
                  padding: '3px 7px',
                  borderRadius: '3px',
                  border: `1px solid ${mapTileLayer === 'SATELLITE' ? '#10B981' : isLight ? '#CBD5E1' : '#334155'}`,
                  background: isLight ? '#F1F5F9' : '#111827',
                  color: isLight ? '#334155' : '#CBD5E1',
                  fontSize: '10px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <IconGlobe size={11} /> Satellite
              </button>
              <button
                type="button"
                onClick={() => setMapTileLayer('RELIEF_TOPO')}
                style={{
                  padding: '3px 7px',
                  borderRadius: '3px',
                  border: `1px solid ${mapTileLayer === 'RELIEF_TOPO' ? '#F59E0B' : isLight ? '#CBD5E1' : '#334155'}`,
                  background: isLight ? '#F1F5F9' : '#111827',
                  color: isLight ? '#334155' : '#CBD5E1',
                  fontSize: '10px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <IconMountain size={11} /> Relief
              </button>
            </div>
          )}

          {mapEngine !== 'PMTILES' && (
            <button
              type="button"
              onClick={() => setShowHubs((v) => !v)}
              style={{
                padding: '3px 8px',
                borderRadius: '3px',
                border: `1px solid ${showHubs ? '#F59E0B' : isLight ? '#CBD5E1' : '#334155'}`,
                background: showHubs ? (isLight ? '#FEF3C7' : '#78350F') : 'transparent',
                color: showHubs ? (isLight ? '#B45309' : '#FDE68A') : '#64748B',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '10px',
              }}
            >
              Hubs DZ
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowGeofences((v) => !v)}
            style={{
              padding: '3px 8px',
              borderRadius: '3px',
              border: `1px solid ${showGeofences ? '#2563EB' : isLight ? '#CBD5E1' : '#334155'}`,
              background: showGeofences ? (isLight ? '#EFF6FF' : '#1E3A8A') : 'transparent',
              color: showGeofences ? (isLight ? '#1D4ED8' : '#BFDBFE') : '#64748B',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: '10px',
            }}
          >
            Géorepérage ({geofences.length})
          </button>

          <button
            type="button"
            onClick={() => setShowBreadcrumbs((v) => !v)}
            style={{
              padding: '3px 8px',
              borderRadius: '3px',
              border: `1px solid ${showBreadcrumbs ? '#059669' : isLight ? '#CBD5E1' : '#334155'}`,
              background: showBreadcrumbs ? (isLight ? '#ECFDF5' : '#064E3B') : 'transparent',
              color: showBreadcrumbs ? (isLight ? '#065F46' : '#A7F3D0') : '#64748B',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: '10px',
            }}
          >
            Trace 15m
          </button>

          <button
            type="button"
            onClick={() => setShowCorridors((v) => !v)}
            style={{
              padding: '3px 8px',
              borderRadius: '3px',
              border: `1px solid ${showCorridors ? '#0284C7' : isLight ? '#CBD5E1' : '#334155'}`,
              background: showCorridors ? (isLight ? '#E0F2FE' : '#0C4A6E') : 'transparent',
              color: showCorridors ? (isLight ? '#0369A1' : '#BAE6FD') : '#64748B',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: '10px',
            }}
          >
            Corridors RN/A1
          </button>
        </div>

        {/* Barre basse compacte */}
        <div
          style={{
            width: '100%',
            height: '28px',
            background: isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(15, 23, 42, 0.94)',
            border: `1px solid ${isLight ? '#CBD5E1' : '#334155'}`,
            borderRadius: '4px',
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '10px',
            color: isLight ? '#64748B' : '#94A3B8',
            pointerEvents: 'auto',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, overflow: 'hidden' }}>
            <span>
              Zoom: <strong style={{ color: isLight ? '#0F172A' : '#F8FAFC' }}>{zoom.toFixed(1)}x</strong>
            </span>
            {isOsmActive && (
              <>
                <span style={{ color: isLight ? '#CBD5E1' : '#475569' }}>•</span>
                <span>
                  Tuiles: <strong style={{ color: isLight ? '#0F172A' : '#F8FAFC' }}>{tileCount}</strong>
                </span>
              </>
            )}
            <span style={{ color: isLight ? '#CBD5E1' : '#475569' }}>•</span>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              GPS:{' '}
              <strong ref={cursorCoordsRef} style={{ color: isLight ? '#0F172A' : '#F8FAFC' }}>
                {selectedVehicle
                  ? `${selectedVehicle.gps.latitude.toFixed(4)}°N, ${selectedVehicle.gps.longitude.toFixed(4)}°E`
                  : '58 Wilayas DZ'}
              </strong>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <FleetMemoryPill isLight={isLight} />
            <span style={{ color: '#10B981', fontWeight: 700, fontSize: '9px', letterSpacing: '0.05em' }}>
              SOUVERAINETÉ GNSS • DZ
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
