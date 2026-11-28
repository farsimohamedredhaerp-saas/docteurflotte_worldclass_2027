'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  addProtocol,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerCount,
  setWorkerUrl,
  type GeoJSONSource,
  type LayerSpecification,
  type MapLayerMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Protocol } from 'pmtiles';
import { layers, namedFlavor } from '@protomaps/basemaps';
import { VehicleTelemetryState, GeofenceZone } from './types';
import { useTheme } from '../../context/ThemeContext';
import { useI18n } from '../../lib/i18n';

type GeoJsonData = Parameters<GeoJSONSource['setData']>[0];
type BasemapFlavor = Parameters<typeof layers>[1];

export interface CorridorGeoOverlay {
  id: string;
  code: string;
  name: string;
  coordinates: [number, number][]; // [lon, lat]
  color?: string;
}

export interface SovereignMapLibreHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  recenterAlgeria: () => void;
  flyToPoint: (lat: number, lon: number, zoom?: number) => void;
}

interface SovereignMapLibreProps {
  vehicles: VehicleTelemetryState[];
  selectedVehicle?: VehicleTelemetryState;
  onSelectVehicle: (id: string) => void;
  geofences: GeofenceZone[];
  corridors?: CorridorGeoOverlay[];
  activeRoutePoints?: Array<{ lat: number; lon: number }>;
  focusLocation?: { lat: number; lon: number; zoom?: number } | null;
  mapServerUrl?: string;
  showGeofences?: boolean;
  showCorridors?: boolean;
  showBreadcrumbs?: boolean;
  followVehicle?: boolean;
  showStatusBadge?: boolean;
  onZoomChange?: (zoom: number) => void;
  onFallbackRequested?: (target?: 'SOVEREIGN_LOCAL' | 'OSM_TILES') => void;
}

const DEFAULT_MAP_SERVER_URL = process.env.NEXT_PUBLIC_MAP_SERVER_URL || '/maps';
const IS_SOVEREIGN_OFFLINE_ONLY = process.env.NEXT_PUBLIC_SOVEREIGN_OFFLINE_ONLY !== 'false';

let runtimeConfigured = false;
const pmtilesAvailabilityCache = new Map<string, boolean>();

function ensureMapLibreRuntime() {
  if (typeof window !== 'undefined') {
    setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
  }
  if (runtimeConfigured) return;
  try {
    // 1 seul Web Worker MapLibre évite de multiplier la RAM par CPU/2 sur poste Windows
    setWorkerCount(1);
  } catch {
    // Ignore si worker déjà initialisé
  }
  const protocol = new Protocol();
  addProtocol('pmtiles', protocol.tile);
  runtimeConfigured = true;
}

function resolveStatusColor(status: VehicleTelemetryState['status']): string {
  switch (status) {
    case 'DTC_CRITICAL':
      return '#EF4444';
    case 'IDLE_WARNING':
      return '#F59E0B';
    case 'MOTION':
      return '#10B981';
    case 'PARKED_OFF':
    case 'OFFLINE':
    default:
      return '#64748B';
  }
}

function buildCirclePolygon(
  centerLat: number,
  centerLng: number,
  radiusKm: number,
  steps = 28,
): [number, number][] {
  const coords: [number, number][] = [];
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * Math.cos((centerLat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    coords.push([centerLng + dLon * Math.cos(angle), centerLat + dLat * Math.sin(angle)]);
  }
  return coords;
}

/**
 * Composant Cartographique Souverain 100% Hors-Ligne (MapLibre GL JS v6 + PMTiles)
 * Optimisé pour faible empreinte RAM/VRAM et stabilité WebGL sans réinstanciations.
 */
export const SovereignMapLibre = forwardRef<SovereignMapLibreHandle, SovereignMapLibreProps>(
  function SovereignMapLibre(
    {
      vehicles,
      selectedVehicle,
      onSelectVehicle,
      geofences,
      corridors = [],
      activeRoutePoints = [],
      focusLocation = null,
      mapServerUrl = DEFAULT_MAP_SERVER_URL,
      showGeofences = true,
      showCorridors = true,
      showBreadcrumbs = true,
      followVehicle = false,
      showStatusBadge = false,
      onZoomChange,
      onFallbackRequested,
    },
    ref,
  ) {
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapInstanceRef = useRef<MapLibreMap | null>(null);
    const onSelectVehicleRef = useRef(onSelectVehicle);
    onSelectVehicleRef.current = onSelectVehicle;
    const onFallbackRequestedRef = useRef(onFallbackRequested);
    onFallbackRequestedRef.current = onFallbackRequested;
    const onZoomChangeRef = useRef(onZoomChange);
    onZoomChangeRef.current = onZoomChange;

    const lastAutoSelectedIdRef = useRef<string | undefined>(undefined);

    const [isMapReady, setIsMapReady] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const { theme } = useTheme();
    const { locale } = useI18n();
    const isLight = theme === 'light';
    const basemapLang = locale === 'ar' ? 'ar' : locale === 'en' ? 'en' : 'fr';

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: () => {
          const map = mapInstanceRef.current;
          if (map) map.zoomIn({ duration: 200 });
        },
        zoomOut: () => {
          const map = mapInstanceRef.current;
          if (map) map.zoomOut({ duration: 200 });
        },
        recenterAlgeria: () => {
          const map = mapInstanceRef.current;
          if (map) {
            map.easeTo({ center: [3.0, 32.5], zoom: 5.4, pitch: 0, duration: 450 });
          }
        },
        flyToPoint: (lat: number, lon: number, zoom?: number) => {
          const map = mapInstanceRef.current;
          if (map) {
            map.easeTo({
              center: [lon, lat],
              zoom: zoom ?? Math.max(map.getZoom(), 10.5),
              duration: 450,
            });
          }
        },
      }),
      [],
    );

    const vehiclesGeoJson = useMemo<GeoJsonData>(
      () => ({
        type: 'FeatureCollection',
        features: vehicles
          .filter(
            (v) =>
              v.hasGpsFix !== false &&
              Number.isFinite(v.gps.latitude) &&
              Number.isFinite(v.gps.longitude) &&
              !(v.gps.latitude === 0 && v.gps.longitude === 0),
          )
          .map((v) => ({
            type: 'Feature',
            id: v.id,
            geometry: {
              type: 'Point',
              coordinates: [v.gps.longitude, v.gps.latitude],
            },
            properties: {
              id: v.id,
              plate: v.registrationNumber,
              speedKmh: Math.round(v.gps.speedKmh || 0),
              statusColor: resolveStatusColor(v.status),
              isSelected: selectedVehicle?.id === v.id ? 1 : 0,
            },
          })),
      }),
      [vehicles, selectedVehicle?.id],
    );

    const breadcrumbsGeoJson = useMemo<GeoJsonData>(() => {
      const pts = selectedVehicle?.breadcrumbs || [];
      return {
        type: 'FeatureCollection',
        features:
          pts.length >= 2
            ? [
                {
                  type: 'Feature',
                  geometry: {
                    type: 'LineString',
                    coordinates: pts.map((p) => [p.longitude, p.latitude]),
                  },
                  properties: {},
                },
              ]
            : [],
      };
    }, [selectedVehicle?.breadcrumbs]);

    const geofencesGeoJson = useMemo<GeoJsonData>(
      () => ({
        type: 'FeatureCollection',
        features: geofences.map((g) => ({
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [buildCirclePolygon(g.centerLat, g.centerLng, g.radiusKm)],
          },
          properties: {
            id: g.id,
            name: g.name,
            color: g.colorHex || '#38BDF8',
          },
        })),
      }),
      [geofences],
    );

    const corridorsGeoJson = useMemo<GeoJsonData>(
      () => ({
        type: 'FeatureCollection',
        features: corridors.map((c) => ({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: c.coordinates,
          },
          properties: {
            id: c.id,
            code: c.code,
            name: c.name,
            color: c.color || '#38BDF8',
          },
        })),
      }),
      [corridors],
    );

    const activeRouteGeoJson = useMemo<GeoJsonData>(
      () => ({
        type: 'FeatureCollection',
        features:
          activeRoutePoints.length >= 2
            ? [
                {
                  type: 'Feature',
                  geometry: {
                    type: 'LineString',
                    coordinates: activeRoutePoints.map((p) => [p.lon, p.lat]),
                  },
                  properties: { name: 'Valhalla PL Route' },
                },
              ]
            : [],
      }),
      [activeRoutePoints],
    );

    // Conserver les dernières données GeoJSON pour l'initialisation sans dépendre de leurs références
    const latestGeoDataRef = useRef({
      vehiclesGeoJson,
      breadcrumbsGeoJson,
      geofencesGeoJson,
      corridorsGeoJson,
      activeRouteGeoJson,
      showGeofences,
      showCorridors,
      showBreadcrumbs,
    });
    latestGeoDataRef.current = {
      vehiclesGeoJson,
      breadcrumbsGeoJson,
      geofencesGeoJson,
      corridorsGeoJson,
      activeRouteGeoJson,
      showGeofences,
      showCorridors,
      showBreadcrumbs,
    };

    useEffect(() => {
      let isCancelled = false;
      let resizeObserver: ResizeObserver | null = null;
      let resizeRaf: number | null = null;

      async function initMap() {
        const container = mapContainerRef.current;
        if (!container) return;
        setIsMapReady(false);
        setLoadError(null);

        try {
          const cleanServerUrl = mapServerUrl.replace(/\/+$/, '');
          const pmtilesHttpUrl = `${cleanServerUrl}/algeria.pmtiles`;

          // Vérification pré-vol Byte-Range locale mise en cache pour éviter les sondes répétées
          let isAvailable = pmtilesAvailabilityCache.get(pmtilesHttpUrl);
          if (isAvailable === undefined) {
            const probe = await fetch(pmtilesHttpUrl, {
              method: 'GET',
              headers: { Range: 'bytes=0-63' },
            }).catch(() => null);
            isAvailable = Boolean(probe && (probe.ok || probe.status === 206));
            pmtilesAvailabilityCache.set(pmtilesHttpUrl, isAvailable);
          }

          if (!isAvailable) {
            throw new Error(`Archive PMTiles locale absente sur ${pmtilesHttpUrl}`);
          }

          if (isCancelled || !mapContainerRef.current) return;
          ensureMapLibreRuntime();

          const baseFlavor = namedFlavor(isLight ? 'light' : 'black');
          const customTheme: BasemapFlavor = isLight
            ? {
                ...baseFlavor,
                background: '#F1F5F9',
                earth: '#FFFFFF',
                water: '#DBEAFE',
                highway: '#2563EB',
                major: '#94A3B8',
                minor_a: '#CBD5E1',
                minor_b: '#E2E8F0',
                buildings: '#E2E8F0',
              }
            : {
                ...baseFlavor,
                background: '#020617',
                earth: '#090D16',
                water: '#0F172A',
                highway: '#334155',
                major: '#1E293B',
                minor_a: '#131C2E',
                minor_b: '#0F172A',
                buildings: '#0F172A',
              };

          const styleObj: StyleSpecification = {
            version: 8,
            glyphs: `${cleanServerUrl}/fonts/{fontstack}/{range}.pbf`,
            sprite: `${cleanServerUrl}/sprites/${isLight ? 'light' : 'dark'}`,
            sources: {
              protomaps: {
                type: 'vector',
                url: `pmtiles://${pmtilesHttpUrl}`,
                attribution: '© OpenStreetMap contributors (ODbL) • DocteurFlotte DZ',
              },
            },
            layers: layers('protomaps', customTheme, { lang: basemapLang }) as LayerSpecification[],
          };

          const cappedPixelRatio =
            typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;

          const map = new MapLibreMap({
            container: mapContainerRef.current,
            style: styleObj,
            center: [3.0588, 34.5],
            zoom: 5.8,
            minZoom: 4,
            maxZoom: 18,
            pitch: 0,
            pixelRatio: cappedPixelRatio,
            maxTileCacheSize: 24,
            maxTileCacheZoomLevels: 3,
            fadeDuration: 0,
            renderWorldCopies: false,
            refreshExpiredTiles: false,
            collectResourceTiming: false,
            attributionControl: { compact: true },
            maxBounds: [
              [-9.5, 18.0],
              [13.0, 38.5],
            ],
          });

          map.addControl(new NavigationControl({ showCompass: true }), 'bottom-right');

          if (typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(() => {
              if (resizeRaf) cancelAnimationFrame(resizeRaf);
              resizeRaf = requestAnimationFrame(() => {
                if (mapInstanceRef.current) {
                  mapInstanceRef.current.resize();
                }
              });
            });
            resizeObserver.observe(mapContainerRef.current);
          }

          map.on('zoomend', () => {
            onZoomChangeRef.current?.(map.getZoom());
          });

          map.on('load', () => {
            if (isCancelled) {
              map.remove();
              return;
            }

            const snap = latestGeoDataRef.current;

            // 1. Géofences
            map.addSource('geofences', { type: 'geojson', data: snap.geofencesGeoJson });
            map.addLayer({
              id: 'geofences-fill',
              type: 'fill',
              source: 'geofences',
              layout: { visibility: snap.showGeofences ? 'visible' : 'none' },
              paint: {
                'fill-color': ['get', 'color'],
                'fill-opacity': 0.12,
              },
            });
            map.addLayer({
              id: 'geofences-outline',
              type: 'line',
              source: 'geofences',
              layout: { visibility: snap.showGeofences ? 'visible' : 'none' },
              paint: {
                'line-color': ['get', 'color'],
                'line-width': 1.5,
                'line-dasharray': [3, 2],
              },
            });

            // 2. Corridors Algériens (RN1, A1, RN3, RN50)
            map.addSource('algeria-corridors', { type: 'geojson', data: snap.corridorsGeoJson });
            map.addLayer({
              id: 'algeria-corridors-line',
              type: 'line',
              source: 'algeria-corridors',
              layout: { visibility: snap.showCorridors ? 'visible' : 'none' },
              paint: {
                'line-color': ['get', 'color'],
                'line-width': 2.5,
                'line-opacity': 0.78,
              },
            });

            // 3. Trace 15m véhicule sélectionné
            map.addSource('vehicle-breadcrumbs', { type: 'geojson', data: snap.breadcrumbsGeoJson });
            map.addLayer({
              id: 'vehicle-breadcrumbs-line',
              type: 'line',
              source: 'vehicle-breadcrumbs',
              layout: { visibility: snap.showBreadcrumbs ? 'visible' : 'none' },
              paint: {
                'line-color': '#10B981',
                'line-width': 3,
                'line-opacity': 0.85,
              },
            });

            // 4. Itinéraire Valhalla actif
            map.addSource('active-route', { type: 'geojson', data: snap.activeRouteGeoJson });
            map.addLayer({
              id: 'active-route-line',
              type: 'line',
              source: 'active-route',
              paint: {
                'line-color': '#10B981',
                'line-width': 4,
                'line-opacity': 0.92,
              },
            });

            // 5. Flotte temps réel avec clustering
            map.addSource('fleet-vehicles', {
              type: 'geojson',
              data: snap.vehiclesGeoJson,
              cluster: true,
              clusterMaxZoom: 9,
              clusterRadius: 40,
            });

            map.addLayer({
              id: 'fleet-clusters',
              type: 'circle',
              source: 'fleet-vehicles',
              filter: ['has', 'point_count'],
              paint: {
                'circle-color': '#0284C7',
                'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 50, 28],
                'circle-stroke-width': 2,
                'circle-stroke-color': '#FFFFFF',
              },
            });

            map.addLayer({
              id: 'fleet-cluster-count',
              type: 'symbol',
              source: 'fleet-vehicles',
              filter: ['has', 'point_count'],
              layout: {
                'text-field': '{point_count_abbreviated}',
                'text-size': 12,
              },
              paint: {
                'text-color': '#FFFFFF',
              },
            });

            map.addLayer({
              id: 'fleet-vehicle-points',
              type: 'circle',
              source: 'fleet-vehicles',
              filter: ['!', ['has', 'point_count']],
              paint: {
                'circle-radius': ['case', ['==', ['get', 'isSelected'], 1], 10, 7],
                'circle-color': ['get', 'statusColor'],
                'circle-stroke-width': ['case', ['==', ['get', 'isSelected'], 1], 3, 1.5],
                'circle-stroke-color': '#FFFFFF',
              },
            });

            map.addLayer({
              id: 'fleet-vehicle-labels',
              type: 'symbol',
              source: 'fleet-vehicles',
              filter: ['!', ['has', 'point_count']],
              layout: {
                'text-field': ['get', 'plate'],
                'text-size': 11,
                'text-offset': [0, 1.4],
                'text-anchor': 'top',
                'text-optional': true,
              },
              paint: {
                'text-color': isLight ? '#0F172A' : '#F8FAFC',
                'text-halo-color': isLight ? '#FFFFFF' : '#020617',
                'text-halo-width': 1.5,
              },
            });

            map.on('click', 'fleet-vehicle-points', (e: MapLayerMouseEvent) => {
              const feature = e.features?.[0];
              const id = feature?.properties?.id;
              if (typeof id === 'string') {
                onSelectVehicleRef.current(id);
              }
            });

            map.on('mouseenter', 'fleet-vehicle-points', () => {
              map.getCanvas().style.cursor = 'pointer';
            });
            map.on('mouseleave', 'fleet-vehicle-points', () => {
              map.getCanvas().style.cursor = '';
            });

            mapInstanceRef.current = map;
            setIsMapReady(true);
            onZoomChangeRef.current?.(map.getZoom());
          });

          map.on('error', (e: { error?: { message?: string } }) => {
            const msg = e?.error?.message || '';
            if (msg && !msg.includes('404')) {
              console.warn('[SovereignMapLibre] Flux cartographique:', msg);
            }
          });
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);
          if (!isCancelled) {
            setLoadError(errMsg || 'Archive PMTiles locale indisponible');
            onFallbackRequestedRef.current?.('SOVEREIGN_LOCAL');
          }
        }
      }

      initMap();

      return () => {
        isCancelled = true;
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
        if (resizeObserver) resizeObserver.disconnect();
        if (mapInstanceRef.current) {
          try {
            mapInstanceRef.current.remove();
          } catch {
            // Ignore cleanup error
          }
          mapInstanceRef.current = null;
        }
      };
    }, [mapServerUrl, isLight, basemapLang]);

    // Mise à jour dynamique des sources GeoJSON sans jamais réinstancier WebGL
    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady) return;
      (map.getSource('fleet-vehicles') as GeoJSONSource | undefined)?.setData(vehiclesGeoJson);
    }, [vehiclesGeoJson, isMapReady]);

    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady) return;
      (map.getSource('vehicle-breadcrumbs') as GeoJSONSource | undefined)?.setData(breadcrumbsGeoJson);
    }, [breadcrumbsGeoJson, isMapReady]);

    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady) return;
      (map.getSource('geofences') as GeoJSONSource | undefined)?.setData(geofencesGeoJson);
    }, [geofencesGeoJson, isMapReady]);

    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady) return;
      (map.getSource('algeria-corridors') as GeoJSONSource | undefined)?.setData(corridorsGeoJson);
    }, [corridorsGeoJson, isMapReady]);

    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady) return;
      (map.getSource('active-route') as GeoJSONSource | undefined)?.setData(activeRouteGeoJson);
    }, [activeRouteGeoJson, isMapReady]);

    // Bascule instantanée de visibilité des calques
    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady) return;
      const geoVis = showGeofences ? 'visible' : 'none';
      const corVis = showCorridors ? 'visible' : 'none';
      const brVis = showBreadcrumbs ? 'visible' : 'none';
      if (map.getLayer('geofences-fill')) map.setLayoutProperty('geofences-fill', 'visibility', geoVis);
      if (map.getLayer('geofences-outline')) map.setLayoutProperty('geofences-outline', 'visibility', geoVis);
      if (map.getLayer('algeria-corridors-line')) map.setLayoutProperty('algeria-corridors-line', 'visibility', corVis);
      if (map.getLayer('vehicle-breadcrumbs-line')) map.setLayoutProperty('vehicle-breadcrumbs-line', 'visibility', brVis);
    }, [showGeofences, showCorridors, showBreadcrumbs, isMapReady]);

    // Recentrage caméra uniquement lors d'un changement de véhicule sélectionné (ou suivi si actif)
    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady || !selectedVehicle) return;

      const isNewSelection = lastAutoSelectedIdRef.current !== selectedVehicle.id;
      if (!isNewSelection && !followVehicle) return;

      if (isNewSelection) {
        lastAutoSelectedIdRef.current = selectedVehicle.id;
        map.easeTo({
          center: [selectedVehicle.gps.longitude, selectedVehicle.gps.latitude],
          zoom: Math.max(map.getZoom(), 9.5),
          duration: 500,
        });
        return;
      }

      // En mode suivi actif, ne recentrer que si le véhicule s'éloigne du centre (> ~2 km)
      const c = map.getCenter();
      const drift = Math.hypot(
        c.lng - selectedVehicle.gps.longitude,
        c.lat - selectedVehicle.gps.latitude,
      );
      if (drift > 0.025) {
        map.easeTo({
          center: [selectedVehicle.gps.longitude, selectedVehicle.gps.latitude],
          duration: 600,
        });
      }
    }, [
      selectedVehicle?.id,
      selectedVehicle?.gps.latitude,
      selectedVehicle?.gps.longitude,
      followVehicle,
      isMapReady,
    ]);

    useEffect(() => {
      const map = mapInstanceRef.current;
      if (!map || !isMapReady || !focusLocation) return;
      map.easeTo({
        center: [focusLocation.lon, focusLocation.lat],
        zoom: focusLocation.zoom ?? 10.5,
        duration: 500,
      });
    }, [focusLocation?.lat, focusLocation?.lon, focusLocation?.zoom, isMapReady]);

    if (loadError) {
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-6 text-center select-none"
          style={{
            backgroundColor: isLight ? '#F8FAFC' : '#020617',
            color: isLight ? '#0F172A' : '#F8FAFC',
          }}
        >
          <div
            className="w-10 h-10 rounded-sm flex items-center justify-center mb-3 font-mono font-bold text-xs"
            style={{
              backgroundColor: isLight ? '#EFF6FF' : '#172554',
              border: `1px solid ${isLight ? '#BFDBFE' : '#1D4ED8'}`,
              color: '#2563EB',
            }}
          >
            PMT
          </div>
          <h4
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: isLight ? '#0F172A' : '#F8FAFC' }}
          >
            Cartographie Souveraine PMTiles
          </h4>
          <p
            className="text-[11px] max-w-sm mt-1 mb-3"
            style={{ color: isLight ? '#64748B' : '#94A3B8' }}
          >
            Archive <code style={{ color: isLight ? '#0F172A' : '#E2E8F0' }}>{mapServerUrl}/algeria.pmtiles</code> non détectée. Exécutez <code style={{ color: isLight ? '#0F172A' : '#E2E8F0' }}>setup-sovereign-maps</code> pour activer les tuiles vectorielles locales.
          </p>
          <div className="flex gap-2 flex-wrap justify-center mt-2">
            {!IS_SOVEREIGN_OFFLINE_ONLY && (
              <button
                onClick={() => onFallbackRequestedRef.current?.('OSM_TILES')}
                className="px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: '#0284C7',
                  color: '#FFFFFF',
                  border: 'none',
                }}
              >
                Activer OpenStreetMap (Connecté)
              </button>
            )}
            <button
              onClick={() => onFallbackRequestedRef.current?.('SOVEREIGN_LOCAL')}
              className="px-3 py-1.5 rounded-sm text-xs font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
                border: `1px solid ${isLight ? '#CBD5E1' : '#334155'}`,
                color: isLight ? '#0F172A' : '#F8FAFC',
              }}
            >
              Moteur 100% Souverain Local (Hors-Ligne)
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        className="relative w-full h-full overflow-hidden"
        style={{
          backgroundColor: isLight ? '#F1F5F9' : '#020617',
        }}
      >
        <div ref={mapContainerRef} className="w-full h-full" />

        {showStatusBadge && (
          <div
            className="absolute top-3 left-3 z-10 flex items-center gap-2 px-2 py-1 rounded-sm text-[10px] font-mono"
            style={{
              backgroundColor: isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(2, 6, 23, 0.94)',
              border: `1px solid ${isLight ? '#CBD5E1' : '#1E293B'}`,
              color: isLight ? '#0F172A' : '#F8FAFC',
              boxShadow: isLight ? '0 2px 8px rgba(0, 0, 0, 0.08)' : '0 4px 12px rgba(0, 0, 0, 0.5)',
            }}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold text-emerald-600 dark:text-emerald-400">PMTiles Souverain</span>
            <span style={{ color: isLight ? '#CBD5E1' : '#475569' }}>•</span>
            <span style={{ color: isLight ? '#64748B' : '#94A3B8' }}>
              100% Local (206 Byte-Range · {basemapLang.toUpperCase()})
            </span>
          </div>
        )}
      </div>
    );
  },
);
