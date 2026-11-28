'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GeofenceZone, VehicleTelemetryState } from './types';
import { IconAlertOctagon } from '../navigation/TechIcons';

export const MERCATOR_MAX_LAT = 85.05112878;
export const MIN_ZOOM = 4.5;
export const MAX_ZOOM = 19.0;

function lon2tile(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * Math.pow(2, zoom);
}

function lat2tile(lat: number, zoom: number): number {
  const clampedLat = Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
    Math.pow(2, zoom)
  );
}

function tile2lon(x: number, zoom: number): number {
  return (x / Math.pow(2, zoom)) * 360 - 180;
}

function tile2lat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, zoom);
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat));
}

export const STRATEGIC_CORRIDORS = [
  {
    id: 'corridor-a1',
    code: 'A1',
    nameFr: 'A1 Autoroute Est-Ouest (Frontière Ouest -> Frontière Est)',
    nameAr: 'الطريق السيار شرق-غرب (الحدود الغربية ← الحدود الشرقية)',
    nameEn: 'A1 East-West Highway (West Border -> East Border)',
    points: [
      { lat: 34.88, lng: -1.31 },
      { lat: 35.20, lng: -0.63 },
      { lat: 35.70, lng: -0.63 },
      { lat: 35.93, lng: 0.09 },
      { lat: 36.16, lng: 1.33 },
      { lat: 36.47, lng: 2.83 },
      { lat: 36.75, lng: 3.05 },
      { lat: 36.73, lng: 3.28 },
      { lat: 36.37, lng: 3.90 },
      { lat: 36.19, lng: 5.41 },
      { lat: 36.36, lng: 6.61 },
      { lat: 36.75, lng: 7.40 },
      { lat: 36.90, lng: 7.76 },
      { lat: 36.88, lng: 8.44 },
    ],
  },
  {
    id: 'corridor-rn1',
    code: 'RN1',
    nameFr: 'RN1 La Trans-Saharienne (Alger -> Grand Sud -> In Guezzam)',
    nameAr: 'الطريق الوطني رقم 1 العابر للصحراء (الجزائر ← أقصى الجنوب ← عين قزام)',
    nameEn: 'RN1 Trans-Saharan Highway (Algiers -> Deep South -> In Guezzam)',
    points: [
      { lat: 36.75, lng: 3.05 },
      { lat: 36.47, lng: 2.83 },
      { lat: 36.26, lng: 2.75 },
      { lat: 35.88, lng: 2.92 },
      { lat: 34.67, lng: 3.25 },
      { lat: 33.80, lng: 2.86 },
      { lat: 32.49, lng: 3.67 },
      { lat: 30.58, lng: 2.87 },
      { lat: 27.20, lng: 2.47 },
      { lat: 25.50, lng: 3.80 },
      { lat: 22.79, lng: 5.52 },
      { lat: 18.96, lng: 5.71 },
    ],
  },
  {
    id: 'corridor-rn3',
    code: 'RN3',
    nameFr: 'RN5 / RN3 Axe Pétrolier Hassi Messaoud & Djanet',
    nameAr: 'الطريق الوطني 3 / 5 المحور البترولي حاسي مسعود وجانت',
    nameEn: 'RN5 / RN3 Petrochemical Axis Hassi Messaoud & Djanet',
    points: [
      { lat: 36.36, lng: 6.61 },
      { lat: 35.56, lng: 6.17 },
      { lat: 34.85, lng: 5.73 },
      { lat: 33.10, lng: 6.06 },
      { lat: 31.95, lng: 5.33 },
      { lat: 31.68, lng: 6.07 },
      { lat: 28.05, lng: 9.60 },
      { lat: 26.49, lng: 8.48 },
      { lat: 24.55, lng: 9.48 },
    ],
  },
  {
    id: 'corridor-rn50',
    code: 'RN50',
    nameFr: 'RN50 Axe Stratégique Minier Gara Djebilet - Tindouf - Béchar',
    nameAr: 'الطريق الوطني رقم 50 المحور المنجمي غار جبيلات - تندوف - بشار',
    nameEn: 'RN50 Strategic Mining Axis Gara Djebilet - Tindouf - Béchar',
    points: [
      { lat: 31.62, lng: -2.22 },
      { lat: 31.02, lng: -2.73 },
      { lat: 29.41, lng: -3.25 },
      { lat: 28.42, lng: -5.67 },
      { lat: 27.67, lng: -8.14 },
      { lat: 26.88, lng: -7.15 },
    ],
  },
];

const ALGERIA_TERRITORY_POLYGON = [
  { lat: 35.08, lng: -2.21 },
  { lat: 35.15, lng: -1.86 },
  { lat: 35.30, lng: -1.39 },
  { lat: 35.70, lng: -0.64 },
  { lat: 35.85, lng: -0.28 },
  { lat: 35.93, lng: 0.09 },
  { lat: 36.51, lng: 1.31 },
  { lat: 36.59, lng: 2.44 },
  { lat: 36.75, lng: 3.06 },
  { lat: 36.91, lng: 3.91 },
  { lat: 36.75, lng: 5.08 },
  { lat: 36.82, lng: 5.77 },
  { lat: 36.88, lng: 6.91 },
  { lat: 36.90, lng: 7.76 },
  { lat: 36.90, lng: 8.44 },
  { lat: 36.45, lng: 8.35 },
  { lat: 35.40, lng: 8.30 },
  { lat: 34.00, lng: 8.10 },
  { lat: 33.00, lng: 9.20 },
  { lat: 30.25, lng: 9.60 },
  { lat: 27.50, lng: 9.80 },
  { lat: 24.96, lng: 10.18 },
  { lat: 23.50, lng: 11.99 },
  { lat: 21.50, lng: 11.00 },
  { lat: 19.14, lng: 8.50 },
  { lat: 18.96, lng: 5.71 },
  { lat: 19.50, lng: 3.00 },
  { lat: 21.33, lng: 0.95 },
  { lat: 23.50, lng: -1.50 },
  { lat: 25.00, lng: -4.83 },
  { lat: 26.00, lng: -6.50 },
  { lat: 27.30, lng: -8.67 },
  { lat: 28.50, lng: -8.67 },
  { lat: 29.80, lng: -7.00 },
  { lat: 31.62, lng: -2.22 },
  { lat: 32.30, lng: -1.50 },
  { lat: 33.50, lng: -1.80 },
  { lat: 34.85, lng: -1.80 },
  { lat: 35.08, lng: -2.21 },
];

export const STRATEGIC_HUBS_COUNT = 16;

const STRATEGIC_HUBS = [
  { nameFr: 'ALGER (Hub Central)', nameAr: 'الجزائر', nameEn: 'ALGIERS', lat: 36.75, lng: 3.06, type: 'PORT' },
  { nameFr: 'ORAN (Hub Ouest)', nameAr: 'وهران', nameEn: 'ORAN', lat: 35.70, lng: -0.64, type: 'PORT' },
  { nameFr: 'ARZEW (GNL)', nameAr: 'أرزيو', nameEn: 'ARZEW', lat: 35.85, lng: -0.28, type: 'ENERGY' },
  { nameFr: 'ANNABA (Port)', nameAr: 'عنابة', nameEn: 'ANNABA', lat: 36.90, lng: 7.76, type: 'PORT' },
  { nameFr: 'SKIKDA (Pétrochimie)', nameAr: 'سكيكدة', nameEn: 'SKIKDA', lat: 36.88, lng: 6.91, type: 'PORT' },
  { nameFr: 'BÉJAÏA (Port)', nameAr: 'بجاية', nameEn: 'BEJAIA', lat: 36.75, lng: 5.08, type: 'PORT' },
  { nameFr: 'CONSTANTINE', nameAr: 'قسنطينة', nameEn: 'CONSTANTINE', lat: 36.36, lng: 6.61, type: 'HUB' },
  { nameFr: 'SÉTIF', nameAr: 'سطيف', nameEn: 'SETIF', lat: 36.19, lng: 5.41, type: 'HUB' },
  { nameFr: 'GHARDAÏA', nameAr: 'غرداية', nameEn: 'GHARDAIA', lat: 32.49, lng: 3.67, type: 'HUB' },
  { nameFr: 'HASSI MESSAOUD', nameAr: 'حاسي مسعود', nameEn: 'HASSI MESSAOUD', lat: 31.68, lng: 6.07, type: 'ENERGY' },
  { nameFr: 'HASSI R\'MEL', nameAr: 'حاسي الرمل', nameEn: 'HASSI R\'MEL', lat: 32.93, lng: 3.27, type: 'ENERGY' },
  { nameFr: 'BÉCHAR', nameAr: 'بشار', nameEn: 'BECHAR', lat: 31.62, lng: -2.22, type: 'HUB' },
  { nameFr: 'TINDOUF (Gara Djebilet)', nameAr: 'تندوف', nameEn: 'TINDOUF', lat: 27.67, lng: -8.14, type: 'MINE' },
  { nameFr: 'TAMANRASSET', nameAr: 'تمنراست', nameEn: 'TAMANRASSET', lat: 22.79, lng: 5.52, type: 'HUB' },
  { nameFr: 'IN GUEZZAM', nameAr: 'عين قزام', nameEn: 'IN GUEZZAM', lat: 18.96, lng: 5.71, type: 'BORDER' },
  { nameFr: 'BISKRA', nameAr: 'بسكرة', nameEn: 'BISKRA', lat: 34.85, lng: 5.73, type: 'HUB' },
];

export interface LegacyVectorFleetMapProps {
  vehicles: VehicleTelemetryState[];
  selectedVehicle?: VehicleTelemetryState;
  onSelectVehicle: (id: string) => void;
  geofences: GeofenceZone[];
  isOsmActive: boolean;
  mapTileLayer: 'OSM_DARK' | 'OSM_LIGHT' | 'SATELLITE' | 'RELIEF_TOPO';
  getTileUrl: (
    x: number,
    y: number,
    z: number,
    layer: 'OSM_DARK' | 'OSM_LIGHT' | 'SATELLITE' | 'RELIEF_TOPO',
  ) => string;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  centerLat: number;
  setCenterLat: React.Dispatch<React.SetStateAction<number>>;
  centerLng: number;
  setCenterLng: React.Dispatch<React.SetStateAction<number>>;
  followVehicle: boolean;
  setFollowVehicle: React.Dispatch<React.SetStateAction<boolean>>;
  showGeofences: boolean;
  showBreadcrumbs: boolean;
  showCorridors: boolean;
  showHubs: boolean;
  isLight: boolean;
  locale: string;
  cursorCoordsRef: React.RefObject<HTMLSpanElement | null>;
  onTileCountChange?: (count: number) => void;
}

export function LegacyVectorFleetMap({
  vehicles,
  selectedVehicle,
  onSelectVehicle,
  geofences,
  isOsmActive,
  mapTileLayer,
  getTileUrl,
  zoom,
  setZoom,
  centerLat,
  setCenterLat,
  centerLng,
  setCenterLng,
  followVehicle,
  setFollowVehicle,
  showGeofences,
  showBreadcrumbs,
  showCorridors,
  showHubs,
  isLight,
  locale,
  cursorCoordsRef,
  onTileCountChange,
}: LegacyVectorFleetMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  const centerLatRef = useRef(centerLat);
  const centerLngRef = useRef(centerLng);
  zoomRef.current = zoom;
  centerLatRef.current = centerLat;
  centerLngRef.current = centerLng;

  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const rafIdRef = useRef<number | null>(null);
  const [dims, setDims] = useState({ width: 900, height: 700 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setDims({
        width: el.clientWidth || Math.round(rect.width) || 900,
        height: el.clientHeight || Math.round(rect.height) || 700,
      });
    };
    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  const targetLat = selectedVehicle?.gps?.latitude;
  const targetLng = selectedVehicle?.gps?.longitude;
  useEffect(() => {
    if (followVehicle && targetLat !== undefined && targetLng !== undefined) {
      setCenterLat(targetLat);
      setCenterLng(targetLng);
    }
  }, [followVehicle, targetLat, targetLng, setCenterLat, setCenterLng]);

  const projectGeoToPixel = useCallback(
    (lat: number, lng: number) => {
      const centerTileX = lon2tile(centerLng, zoom);
      const centerTileY = lat2tile(centerLat, zoom);
      const pointTileX = lon2tile(lng, zoom);
      const pointTileY = lat2tile(lat, zoom);
      return {
        x: Math.round(dims.width / 2 + (pointTileX - centerTileX) * 256),
        y: Math.round(dims.height / 2 + (pointTileY - centerTileY) * 256),
      };
    },
    [centerLat, centerLng, zoom, dims.width, dims.height],
  );

  const unprojectPixelToGeo = useCallback(
    (px: number, py: number) => {
      const centerTileX = lon2tile(centerLng, zoom);
      const centerTileY = lat2tile(centerLat, zoom);
      const tileX = centerTileX + (px - dims.width / 2) / 256;
      const tileY = centerTileY + (py - dims.height / 2) / 256;
      return { lat: tile2lat(tileY, zoom), lng: tile2lon(tileX, zoom) };
    },
    [centerLat, centerLng, zoom, dims.width, dims.height],
  );

  const visibleTiles = useMemo(() => {
    if (!isOsmActive) return [];
    const maxNativeZ = mapTileLayer === 'RELIEF_TOPO' ? 17 : mapTileLayer === 'SATELLITE' ? 18 : 19;
    const intZoom = Math.min(maxNativeZ, Math.floor(zoom));
    const scale = Math.pow(2, zoom - intZoom);
    const tileSize = 256 * scale;

    const centerTileX = lon2tile(centerLng, intZoom);
    const centerTileY = lat2tile(centerLat, intZoom);

    const minX = Math.floor(centerTileX - dims.width / (2 * tileSize)) - 1;
    const maxX = Math.ceil(centerTileX + dims.width / (2 * tileSize)) + 1;
    const minY = Math.floor(centerTileY - dims.height / (2 * tileSize)) - 1;
    const maxY = Math.ceil(centerTileY + dims.height / (2 * tileSize)) + 1;

    const tiles: { x: number; y: number; z: number; left: number; top: number; size: number }[] = [];
    const maxCoord = Math.pow(2, intZoom);

    for (let x = minX; x <= maxX && tiles.length < 36; x++) {
      for (let y = minY; y <= maxY && tiles.length < 36; y++) {
        if (y < 0 || y >= maxCoord) continue;
        const normalizedX = ((x % maxCoord) + maxCoord) % maxCoord;
        tiles.push({
          x: normalizedX,
          y,
          z: intZoom,
          left: dims.width / 2 + (x - centerTileX) * tileSize,
          top: dims.height / 2 + (y - centerTileY) * tileSize,
          size: tileSize,
        });
      }
    }
    return tiles;
  }, [centerLat, centerLng, zoom, dims.width, dims.height, isOsmActive, mapTileLayer]);

  useEffect(() => {
    onTileCountChange?.(visibleTiles.length);
  }, [visibleTiles.length, onTileCountChange]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomDelta = e.deltaY < 0 ? 0.35 : -0.35;
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      const prevZoom = zoomRef.current;
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prevZoom + zoomDelta));
      if (Math.abs(newZoom - prevZoom) < 0.001) return;

      const centerTileX = lon2tile(centerLngRef.current, prevZoom);
      const centerTileY = lat2tile(centerLatRef.current, prevZoom);
      const cursorLat = tile2lat(centerTileY + (py - dims.height / 2) / 256, prevZoom);
      const cursorLng = tile2lon(centerTileX + (px - dims.width / 2) / 256, prevZoom);

      const newCenterTileX = lon2tile(cursorLng, newZoom) - (px - dims.width / 2) / 256;
      const newCenterTileY = lat2tile(cursorLat, newZoom) - (py - dims.height / 2) / 256;
      const newLng = tile2lon(newCenterTileX, newZoom);
      const newLat = Math.max(
        -MERCATOR_MAX_LAT,
        Math.min(MERCATOR_MAX_LAT, tile2lat(newCenterTileY, newZoom)),
      );

      centerLngRef.current = newLng;
      centerLatRef.current = newLat;
      zoomRef.current = newZoom;
      setCenterLng(newLng);
      setCenterLat(newLat);
      setZoom(newZoom);
      setFollowVehicle(false);
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, [dims.width, dims.height, setCenterLat, setCenterLng, setZoom, setFollowVehicle]);

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (cursorCoordsRef.current) {
      const geo = unprojectPixelToGeo(e.clientX - rect.left, e.clientY - rect.top);
      cursorCoordsRef.current.textContent = `${geo.lat.toFixed(4)}°N, ${geo.lng.toFixed(4)}°E`;
    }
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    setDragStart({ x: e.clientX, y: e.clientY });
    if (followVehicle) setFollowVehicle(false);
    if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = requestAnimationFrame(() => {
      const newLng = tile2lon(lon2tile(centerLng, zoom) - dx / 256, zoom);
      const newLat = tile2lat(lat2tile(centerLat, zoom) - dy / 256, zoom);
      setCenterLng(newLng);
      setCenterLat(Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, newLat)));
    });
  };

  const algeriaPath = useMemo(() => {
    return (
      ALGERIA_TERRITORY_POLYGON.map((pt, idx) => {
        const { x, y } = projectGeoToPixel(pt.lat, pt.lng);
        return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
      }).join(' ') + ' Z'
    );
  }, [projectGeoToPixel]);

  const renderedCorridors = useMemo(
    () =>
      STRATEGIC_CORRIDORS.map((corridor) => ({
        pathData: corridor.points
          .map((pt, pIdx) => {
            const { x, y } = projectGeoToPixel(pt.lat, pt.lng);
            return `${pIdx === 0 ? 'M' : 'L'} ${x} ${y}`;
          })
          .join(' '),
      })),
    [projectGeoToPixel],
  );

  const renderedHubs = useMemo(
    () =>
      STRATEGIC_HUBS.map((hub, idx) => {
        const { x, y } = projectGeoToPixel(hub.lat, hub.lng);
        const displayName =
          locale === 'ar' ? hub.nameAr : locale === 'en' ? hub.nameEn : hub.nameFr;
        return {
          ...hub,
          displayName,
          key: idx,
          x,
          y,
          isOffscreen: x < -100 || x > dims.width + 100 || y < -100 || y > dims.height + 100,
        };
      }),
    [projectGeoToPixel, dims.width, dims.height, locale],
  );

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        setIsDragging(true);
        setDragStart({ x: e.clientX, y: e.clientY });
      }}
      onMouseMove={handleMouseMove}
      onMouseUp={() => setIsDragging(false)}
      onMouseLeave={() => setIsDragging(false)}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
    >
      {isOsmActive && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
            filter:
              mapTileLayer === 'OSM_DARK'
                ? 'invert(100%) hue-rotate(180deg) brightness(85%) contrast(125%)'
                : 'none',
          }}
        >
          {visibleTiles.map((t) => (
            <img
              key={`${mapTileLayer}-${t.z}-${t.x}-${t.y}`}
              src={getTileUrl(t.x, t.y, t.z, mapTileLayer)}
              alt=""
              decoding="async"
              onError={(e) => {
                e.currentTarget.style.opacity = '0';
              }}
              style={{
                position: 'absolute',
                left: `${t.left}px`,
                top: `${t.top}px`,
                width: `${t.size}px`,
                height: `${t.size}px`,
                opacity: mapTileLayer === 'OSM_DARK' ? 0.88 : 1,
                pointerEvents: 'none',
              }}
            />
          ))}
        </div>
      )}

      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
        <defs>
          <pattern id="radarGrid" width="100" height="100" patternUnits="userSpaceOnUse">
            <path
              d="M 100 0 L 0 0 0 100"
              fill="none"
              stroke={isLight ? 'rgba(148, 163, 184, 0.25)' : 'rgba(30, 41, 59, 0.35)'}
              strokeWidth="0.5"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#radarGrid)" opacity={isOsmActive ? 0.12 : 1} />

        <path
          d={algeriaPath}
          fill={isOsmActive ? 'transparent' : isLight ? '#FFFFFF' : '#080E1A'}
          stroke={isOsmActive ? (isLight ? '#2563EB' : '#38BDF8') : isLight ? '#2563EB' : '#1E3A8A'}
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {showHubs &&
          renderedHubs.map((hub) => {
            if (hub.isOffscreen) return null;
            const color =
              hub.type === 'PORT' ? '#38BDF8' : hub.type === 'ENERGY' ? '#F59E0B' : '#10B981';
            return (
              <g key={hub.key} opacity={zoom >= 5.2 ? 0.95 : 0.4}>
                <circle cx={hub.x} cy={hub.y} r="3" fill={color} />
                {zoom >= 6.0 && (
                  <text
                    x={hub.x + 8}
                    y={hub.y + 3}
                    fill={isLight ? '#334155' : '#94A3B8'}
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {hub.displayName}
                  </text>
                )}
              </g>
            );
          })}

        {showCorridors &&
          renderedCorridors.map((corridor, idx) => (
            <path
              key={idx}
              d={corridor.pathData}
              fill="none"
              stroke={isLight ? '#2563EB' : '#38BDF8'}
              strokeWidth="1.5"
              strokeDasharray="4,4"
              strokeLinecap="round"
            />
          ))}

        {showGeofences &&
          geofences.map((geo) => {
            const { x, y } = projectGeoToPixel(geo.centerLat, geo.centerLng);
            const edgePoint = projectGeoToPixel(
              geo.centerLat,
              geo.centerLng + geo.radiusKm / (111.32 * Math.cos((geo.centerLat * Math.PI) / 180)),
            );
            const radiusPx = Math.max(4, Math.abs(edgePoint.x - x));
            return (
              <g key={geo.id}>
                <circle cx={x} cy={y} r={radiusPx} fill={geo.colorHex} fillOpacity="0.12" />
                <circle
                  cx={x}
                  cy={y}
                  r={radiusPx}
                  fill="none"
                  stroke={geo.colorHex}
                  strokeWidth="1.5"
                  strokeDasharray="4,3"
                />
              </g>
            );
          })}

        {showBreadcrumbs && selectedVehicle?.breadcrumbs && selectedVehicle.breadcrumbs.length > 1 && (
          <g>
            {selectedVehicle.breadcrumbs.map((pt, index) => {
              if (index === 0) return null;
              const prev = selectedVehicle.breadcrumbs![index - 1];
              if (!prev) return null;
              const p1 = projectGeoToPixel(prev.latitude, prev.longitude);
              const p2 = projectGeoToPixel(pt.latitude, pt.longitude);
              return (
                <line
                  key={index}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#10B981"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        )}
      </svg>

      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {vehicles.map((v) => {
          if (!v.gps) return null;
          const { x, y } = projectGeoToPixel(v.gps.latitude, v.gps.longitude);
          if (x < -80 || x > dims.width + 80 || y < -80 || y > dims.height + 80) return null;

          const isSelected = v.id === selectedVehicle?.id;
          let colorHex = '#64748B';
          if (v.status === 'MOTION') colorHex = '#10B981';
          if (v.status === 'IDLE_WARNING') colorHex = '#F59E0B';
          if (v.status === 'DTC_CRITICAL' || v.dvirStatus?.isBlocked) colorHex = '#EF4444';

          return (
            <div
              key={v.id}
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onSelectVehicle(v.id);
                setFollowVehicle(true);
              }}
              style={{
                position: 'absolute',
                left: `${x}px`,
                top: `${y}px`,
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'auto',
                cursor: 'pointer',
                zIndex: isSelected ? 30 : 15,
              }}
            >
              <div
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: isLight ? '#FFFFFF' : '#090D16',
                  border: `2px solid ${isSelected ? '#2563EB' : colorHex}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <div style={{ transform: `rotate(${v.gps.headingDegrees}deg)` }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill={colorHex}>
                    <polygon points="12 2 19 21 12 17 5 21 12 2" />
                  </svg>
                </div>
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: '34px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  whiteSpace: 'nowrap',
                  background: isLight ? '#FFFFFF' : '#090D16',
                  border: `1px solid ${isSelected ? '#2563EB' : isLight ? '#CBD5E1' : '#334155'}`,
                  borderRadius: '4px',
                  padding: '2px 6px',
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: '10px',
                  color: isLight ? '#0F172A' : '#F8FAFC',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <strong>{v.registrationNumber}</strong>
                <span style={{ color: colorHex, fontWeight: 700 }}>{Math.round(v.gps.speedKmh)} km/h</span>
                {v.dvirStatus?.isBlocked && <IconAlertOctagon size={10} color="#EF4444" />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

