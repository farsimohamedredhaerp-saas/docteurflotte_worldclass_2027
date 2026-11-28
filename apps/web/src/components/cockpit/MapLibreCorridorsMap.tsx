'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { AssetStatus, TelemetryTier, type Asset } from '@docteurflotte/contracts';
import { useI18n } from '../../lib/i18n';
import { formatNumber } from '../../lib/formatters';
import { AuthClient } from '../../lib/api-auth';
import { AssetClient } from '../../lib/api-assets';
import { SovereignMapLibre, type CorridorGeoOverlay } from '../live-cockpit/SovereignMapLibre';
import type { VehicleTelemetryState } from '../live-cockpit/types';

export interface VehicleMapMarker {
  id: string;
  plate: string;
  brandModel: string;
  driverPseudonym: string;
  telemetryTier: TelemetryTier;
  wilayaCode: number;
  wilayaName: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  oilRulRemainingKm: number;
  fuelLevelPct: number;
  hasCusumAlert: boolean;
  roadGradePercent: number;
  corridorName: string;
}

export interface AlgerianCorridor {
  id: string;
  code: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  lengthKm: number;
  keyStops: string[];
  climateRisk: 'HIGH_HEAT_SAND' | 'MOUNTAIN_PASSES' | 'COASTAL_HUMIDITY';
  coordinates: [number, number][]; // [lon, lat]
}

export const ALGERIA_MAJOR_CORRIDORS: AlgerianCorridor[] = [
  {
    id: 'corridor-rn1',
    code: 'RN1',
    nameFr: 'Axe Transsaharien Nord-Sud (Alger — Tamanrasset)',
    nameAr: 'الطريق الوطني رقم 1 — العابر للصحراء',
    nameEn: 'Trans-Saharan North-South Corridor (Algiers — Tamanrasset)',
    lengthKm: 2300,
    keyStops: ['Alger (16)', 'Blida / Chiffa (09)', 'Médéa (26)', 'Djelfa (17)', 'Ghardaïa (47)', 'In Salah (53)', 'Tamanrasset (11)'],
    climateRisk: 'HIGH_HEAT_SAND',
    coordinates: [
      [3.0588, 36.7538],
      [2.8288, 36.4702],
      [2.7525, 36.2642],
      [3.2514, 34.6728],
      [3.6736, 32.4909],
      [2.4607, 27.1935],
      [5.5228, 22.7850],
    ],
  },
  {
    id: 'corridor-a1',
    code: 'A1',
    nameFr: 'Autoroute Est-Ouest (Frontière Maroc — Frontière Tunisie)',
    nameAr: 'الطريق السيار شرق-غرب',
    nameEn: 'East-West Highway (Morocco Border — Tunisia Border)',
    lengthKm: 1216,
    keyStops: ['Tlemcen (13)', 'Oran (31)', 'Chlef (02)', 'Alger (16)', 'Bouira (10)', 'Sétif (19)', 'Constantine (25)', 'Annaba (23)'],
    climateRisk: 'MOUNTAIN_PASSES',
    coordinates: [
      [-1.315, 34.8783],
      [-0.6308, 35.6971],
      [1.3345, 36.1653],
      [3.0588, 36.7538],
      [3.9019, 36.3749],
      [5.4137, 36.1911],
      [6.6147, 36.3650],
      [7.7667, 36.9000],
    ],
  },
  {
    id: 'corridor-rn3',
    code: 'RN3',
    nameFr: 'Axe Pétrochimique & Minier (Skikda — Hassi Messaoud — Illizi)',
    nameAr: 'الطريق الوطني رقم 3 — محور حاسي مسعود',
    nameEn: 'Petrochemical & Energy Corridor (Skikda — Hassi Messaoud — Illizi)',
    lengthKm: 1100,
    keyStops: ['Skikda (21)', 'Constantine (25)', 'Batna (05)', 'Biskra (07)', 'Touggourt (55)', 'Ouargla (30)', 'Illizi (33)'],
    climateRisk: 'HIGH_HEAT_SAND',
    coordinates: [
      [6.9092, 36.8762],
      [6.6147, 36.3650],
      [6.1741, 35.5559],
      [5.7280, 34.8481],
      [6.0580, 33.1053],
      [5.3250, 31.9493],
      [8.4667, 26.4833],
    ],
  },
  {
    id: 'corridor-rn6',
    code: 'RN6',
    nameFr: 'Axe Ouest Saharien (Oran — Béchar — Adrar — Tindouf)',
    nameAr: 'الطريق الوطني رقم 6 — الجنوب الغربي',
    nameEn: 'Southwestern Saharan Corridor (Oran — Béchar — Adrar — Tindouf)',
    lengthKm: 1450,
    keyStops: ['Oran (31)', 'Mascara (29)', 'Saïda (20)', 'Béchar (08)', 'Béni Abbès (52)', 'Adrar (01)'],
    climateRisk: 'HIGH_HEAT_SAND',
    coordinates: [
      [-0.6308, 35.6971],
      [0.1403, 35.3966],
      [0.1517, 34.8303],
      [-2.2167, 31.6167],
      [-2.1667, 30.1333],
      [-0.2939, 27.8742],
    ],
  },
];

interface ValhallaRouteSummary {
  routingSource: 'VALHALLA' | 'DEGRADED_FALLBACK';
  distanceKm: number;
  durationMinutes: number;
  polylinePoints: Array<{ lat: number; lon: number }>;
  elevationProfile: {
    ascentM: number;
    descentM: number;
    maxGradientPct: number;
  };
}

export interface MapLibreCorridorsMapProps {
  vehicles?: VehicleMapMarker[];
  onSelectVehicle?: (vehicle: VehicleMapMarker) => void;
  selectedVehicleId?: string;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const DEMO_CORRIDOR_VEHICLES: VehicleMapMarker[] = [
  {
    id: 'v-shacman-01',
    plate: '01-104-16',
    brandModel: 'Shacman X3000 6x4 Weichai WP12',
    driverPseudonym: 'CHAUFFEUR-MB-8A2F',
    telemetryTier: TelemetryTier.MODE_2_CAN_J1939,
    wilayaCode: 1,
    wilayaName: 'Adrar',
    latitude: 27.87,
    longitude: -0.29,
    speedKmh: 68,
    oilRulRemainingKm: 4200,
    fuelLevelPct: 72,
    hasCusumAlert: false,
    roadGradePercent: 0.8,
    corridorName: 'RN6 (Axe Ouest)',
  },
  {
    id: 'v-renault-02',
    plate: '16-224-09',
    brandModel: 'Renault Trucks Kerax 440 DXi',
    driverPseudonym: 'CHAUFFEUR-AH-91BC',
    telemetryTier: TelemetryTier.MODE_2_CAN_J1939,
    wilayaCode: 9,
    wilayaName: 'Blida',
    latitude: 36.47,
    longitude: 2.83,
    speedKmh: 42,
    oilRulRemainingKm: 11500,
    fuelLevelPct: 54,
    hasCusumAlert: false,
    roadGradePercent: 8.5,
    corridorName: 'RN1 (Transsaharienne)',
  },
  {
    id: 'v-isuzu-03',
    plate: '30-410-18',
    brandModel: 'Isuzu FTR 15T',
    driverPseudonym: 'CHAUFFEUR-SK-33DE',
    telemetryTier: TelemetryTier.MODE_1_GNSS,
    wilayaCode: 30,
    wilayaName: 'Ouargla',
    latitude: 31.95,
    longitude: 5.32,
    speedKmh: 82,
    oilRulRemainingKm: 6800,
    fuelLevelPct: 38,
    hasCusumAlert: false,
    roadGradePercent: 0.2,
    corridorName: 'RN3 (Hassi Messaoud)',
  },
  {
    id: 'v-van-04',
    plate: '16-890-21',
    brandModel: 'Renault Master 2.3 dCi',
    driverPseudonym: 'CHAUFFEUR-YB-12FA',
    telemetryTier: TelemetryTier.MODE_0_DECLARATIVE,
    wilayaCode: 16,
    wilayaName: 'Alger',
    latitude: 36.75,
    longitude: 3.05,
    speedKmh: 0,
    oilRulRemainingKm: 1500,
    fuelLevelPct: 45,
    hasCusumAlert: true,
    roadGradePercent: 3.4,
    corridorName: 'A1 (Est-Ouest)',
  },
];

function mapAssetToMarker(asset: Asset, index: number): VehicleMapMarker {
  const anchor = ALGERIA_MAJOR_CORRIDORS[index % ALGERIA_MAJOR_CORRIDORS.length];
  const [lon, lat] = anchor.coordinates[0];
  const isOperational =
    asset.status === AssetStatus.OPERATIONAL || asset.status === AssetStatus.IN_SERVICE;
  const isFaulted =
    asset.status === AssetStatus.MAINTENANCE_REQUIRED || asset.status === AssetStatus.DOWN;
  return {
    id: asset.id,
    plate: asset.code || asset.name,
    brandModel: [asset.brand, asset.model].filter(Boolean).join(' ') || asset.name,
    driverPseudonym: 'OPÉRATEUR-TENANT',
    telemetryTier:
      asset.dataOrigin === 'TELEMATICS'
        ? TelemetryTier.MODE_2_CAN_J1939
        : TelemetryTier.MODE_0_DECLARATIVE,
    wilayaCode: 16,
    wilayaName: 'Algérie',
    latitude: lat,
    longitude: lon,
    speedKmh: isOperational ? 60 : 0,
    oilRulRemainingKm: Math.max(
      0,
      (asset.nextMaintenanceMeterValue ?? asset.currentMeterValue + 5000) - asset.currentMeterValue,
    ),
    fuelLevelPct: 70,
    hasCusumAlert: isFaulted,
    roadGradePercent: 0,
    corridorName: anchor.code,
  };
}

function toTelemetryState(v: VehicleMapMarker): VehicleTelemetryState {
  return {
    id: v.id,
    registrationNumber: v.plate,
    vin: v.id,
    make: v.brandModel,
    model: v.corridorName,
    category: 'HEAVY_TRUCK',
    categoryLabel: v.corridorName,
    status: v.hasCusumAlert ? 'DTC_CRITICAL' : v.speedKmh > 0 ? 'MOTION' : 'PARKED_OFF',
    driverName: v.driverPseudonym,
    driverPhone: '',
    currentSite: `${v.wilayaName} (${v.wilayaCode})`,
    wilayaCode: String(v.wilayaCode).padStart(2, '0'),
    vhiHealthScore: v.hasCusumAlert ? 48 : 88,
    gps: {
      latitude: v.latitude,
      longitude: v.longitude,
      altitudeMeters: 0,
      headingDegrees: 0,
      speedKmh: v.speedKmh,
    },
    breadcrumbs: [],
    hardware: {
      satellitesCount: 10,
      hdop: 1.0,
      rssiGsmDbm: -75,
      cellularOperator: 'Mobilis',
      batteryVoltageV: 24.2,
      lastPingSecondsAgo: 10,
    },
    can: {
      engineRpm: v.speedKmh > 0 ? 1450 : 0,
      wheelSpeedKmh: v.speedKmh,
      engineLoadPercent: v.speedKmh > 0 ? 55 : 0,
      throttlePercent: 40,
      coolantTempC: 86,
      oilPressureBar: 4.1,
      intakeAirTempC: 35,
      boostPressureBar: 1.2,
      fuelLevelPercent: v.fuelLevelPct,
      fuelLiters: Math.round((v.fuelLevelPct / 100) * 400),
      instantFuelConsumptionL100km: 32,
      fuelDropAnomalyDetected: v.hasCusumAlert,
      adBlueLevelPercent: 80,
      transmissionGear: v.speedKmh > 0 ? 'D10' : 'N',
      parkingBrakeEngaged: v.speedKmh === 0,
    },
    activeDtcs: [],
    odometerKm: 120000,
    engineHours: 3400,
  };
}

export function MapLibreCorridorsMap({
  vehicles = [],
  onSelectVehicle,
  selectedVehicleId,
}: MapLibreCorridorsMapProps) {
  const { t, locale } = useI18n();
  const [activeCorridorId, setActiveCorridorId] = useState<string>('corridor-rn1');
  const [filterTier, setFilterTier] = useState<TelemetryTier | 'ALL'>('ALL');
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleMapMarker | null>(null);
  const [liveVehicles, setLiveVehicles] = useState<VehicleMapMarker[]>([]);
  const [pmtilesFallback, setPmtilesFallback] = useState(false);
  const [valhallaRoute, setValhallaRoute] = useState<ValhallaRouteSummary | null>(null);
  const [isComputingRoute, setIsComputingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [geoQuery, setGeoQuery] = useState('');
  const [geoResults, setGeoResults] = useState<Array<{ wilayaCode: number; nameFr: string; nameAr: string; lat: number; lon: number }>>([]);
  const [focusLocation, setFocusLocation] = useState<{ lat: number; lon: number; zoom?: number } | null>(null);

  useEffect(() => {
    if (vehicles.length > 0) return;
    const session = AuthClient.getSession();
    if (!session.token) return;

    let cancelled = false;
    AssetClient.listAssets(session.token)
      .then((assets) => {
        if (!cancelled) {
          setLiveVehicles(assets.map(mapAssetToMarker));
        }
      })
      .catch(() => {
        // Silencieux : ne remonte pas de fausses données si API indisponible
      });
    return () => {
      cancelled = true;
    };
  }, [vehicles.length]);

  const isDemoModeEnabled = process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  const displayVehicles = useMemo(() => {
    if (vehicles.length > 0) return vehicles;
    if (liveVehicles.length > 0) return liveVehicles;
    return isDemoModeEnabled ? DEMO_CORRIDOR_VEHICLES : [];
  }, [vehicles, liveVehicles, isDemoModeEnabled]);

  const filteredVehicles = useMemo(() => {
    if (filterTier === 'ALL') return displayVehicles;
    return displayVehicles.filter((v) => v.telemetryTier === filterTier);
  }, [displayVehicles, filterTier]);

  const activeCorridor = useMemo(() => {
    return ALGERIA_MAJOR_CORRIDORS.find((c) => c.id === activeCorridorId) || ALGERIA_MAJOR_CORRIDORS[0];
  }, [activeCorridorId]);

  useEffect(() => {
    if (selectedVehicleId) {
      const found = displayVehicles.find((v) => v.id === selectedVehicleId);
      if (found) setSelectedVehicle(found);
    }
  }, [selectedVehicleId, displayVehicles]);

  const getCorridorName = (c: AlgerianCorridor) => {
    if (locale === 'ar') return c.nameAr;
    if (locale === 'en') return c.nameEn;
    return c.nameFr;
  };

  const getTierLabel = (tier: TelemetryTier | 'ALL') => {
    if (tier === 'ALL') {
      return locale === 'ar' ? 'كل المركبات' : locale === 'en' ? 'All Assets' : 'Tous les Actifs';
    }
    if (tier === TelemetryTier.MODE_2_CAN_J1939) {
      return locale === 'ar' ? 'المستوى 2 (CAN)' : locale === 'en' ? 'Tier 2 (CAN)' : 'Mode 2 (CAN)';
    }
    if (tier === TelemetryTier.MODE_1_GNSS) {
      return locale === 'ar' ? 'المستوى 1 (GPS)' : locale === 'en' ? 'Tier 1 (GPS)' : 'Mode 1 (GPS)';
    }
    return locale === 'ar' ? 'المستوى 0 (DVIR)' : locale === 'en' ? 'Tier 0 (DVIR)' : 'Mode 0 (DVIR)';
  };

  const getRiskLabel = (risk: string) => {
    if (risk === 'HIGH_HEAT_SAND') {
      return locale === 'ar' ? 'حرارة قصوى ورمال صحراوية' : locale === 'en' ? 'Extreme Heat & Saharan Dust' : 'Canicule & Silice Saharienne';
    }
    if (risk === 'MOUNTAIN_PASSES') {
      return locale === 'ar' ? 'ممرات جبلية ومنحدرات' : locale === 'en' ? 'Mountain Passes & Inclines' : 'Cols Montagneux & Dévers';
    }
    return locale === 'ar' ? 'رطوبة ساحلية وزحام حضري' : locale === 'en' ? 'Coastal Humidity & Urban Idle' : 'Humidité Côtière & Ralenti Urbain';
  };

  const handleSelect = (v: VehicleMapMarker) => {
    setSelectedVehicle(v);
    if (onSelectVehicle) onSelectVehicle(v);
  };

  const handleSearchWilaya = async (q: string) => {
    setGeoQuery(q);
    if (q.trim().length < 2) {
      setGeoResults([]);
      return;
    }
    const token = AuthClient.getToken();
    if (!token) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/routing/geocode?q=${encodeURIComponent(q.trim())}&limit=5`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (res.ok) {
        const matches = (await res.json()) as Array<{ wilayaCode: number; nameFr: string; nameAr: string; lat: number; lon: number }>;
        setGeoResults(matches);
      }
    } catch {
      // Silencieux si hors-ligne API
    }
  };

  const handleComputeValhallaCorridor = async () => {
    const token = AuthClient.getToken();
    if (!token) {
      setRouteError('Authentification requise pour interroger Valhalla.');
      return;
    }

    const pts = activeCorridor.coordinates;
    const origin = { lat: pts[0][1], lon: pts[0][0] };
    const destination = { lat: pts[pts.length - 1][1], lon: pts[pts.length - 1][0] };
    const waypoints = pts.slice(1, -1).map(([lon, lat]) => ({ lat, lon }));

    setIsComputingRoute(true);
    setRouteError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/routing/truck-route`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          origin,
          destination,
          waypoints,
          costing: 'truck',
          language: locale === 'ar' ? 'ar' : locale === 'en' ? 'en-US' : 'fr-FR',
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as ValhallaRouteSummary;
      setValhallaRoute(data);
    } catch (err: unknown) {
      setRouteError(err instanceof Error ? err.message : 'Erreur Valhalla');
    } finally {
      setIsComputingRoute(false);
    }
  };

  const corridorOverlays = useMemo<CorridorGeoOverlay[]>(
    () =>
      ALGERIA_MAJOR_CORRIDORS.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.nameFr,
        coordinates: c.coordinates,
        color: c.id === activeCorridor.id ? '#38BDF8' : '#475569',
      })),
    [activeCorridor.id],
  );

  const telemetryVehicles = useMemo(
    () => filteredVehicles.map(toTelemetryState),
    [filteredVehicles],
  );

  const getTierBadge = (tier: TelemetryTier) => {
    switch (tier) {
      case TelemetryTier.MODE_2_CAN_J1939:
        return {
          bg: 'var(--df-status-ok-bg)',
          color: 'var(--df-status-ok-text)',
          border: 'var(--df-status-ok-border)',
          label: 'Mode 2 · Full CAN J1939',
        };
      case TelemetryTier.MODE_1_GNSS:
        return {
          bg: 'var(--df-accent-blue-subtle)',
          color: 'var(--df-accent-blue)',
          border: 'var(--df-accent-blue)',
          label: 'Mode 1 · GNSS Standard',
        };
      case TelemetryTier.MODE_0_DECLARATIVE:
      default:
        return {
          bg: 'var(--df-bg-surface-2)',
          color: 'var(--df-text-secondary)',
          border: 'var(--df-border-subtle)',
          label: 'Mode 0 · Déclaratif (DVIR)',
        };
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%', height: '100%', padding: '16px' }}>
      {/* Barre de contrôle des Corridors et des Paliers */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          padding: '14px 18px',
          backgroundColor: 'var(--df-bg-surface-1)',
          borderRadius: 'var(--df-radius-md)',
          border: '1px solid var(--df-border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--df-text-main)' }}>
            {locale === 'ar' ? 'المحور اللوجستي :' : locale === 'en' ? 'Logistics Corridor:' : 'Corridor Logistique :'}
          </span>
          <select
            value={activeCorridorId}
            onChange={(e) => {
              setActiveCorridorId(e.target.value);
              setValhallaRoute(null);
            }}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--df-radius-sm)',
              border: '1px solid var(--df-border-subtle)',
              fontSize: '13px',
              fontWeight: 500,
              backgroundColor: 'var(--df-bg-surface-2)',
              color: 'var(--df-text-main)',
            }}
          >
            {ALGERIA_MAJOR_CORRIDORS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {getCorridorName(c)}
              </option>
            ))}
          </select>

          <button
            onClick={handleComputeValhallaCorridor}
            disabled={isComputingRoute}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--df-radius-sm)',
              border: '1px solid #059669',
              backgroundColor: '#064E3B',
              color: '#A7F3D0',
              fontSize: '12px',
              fontWeight: 600,
              cursor: isComputingRoute ? 'wait' : 'pointer',
            }}
          >
            {isComputingRoute ? 'Calcul Valhalla...' : 'Calculer Tracé PL (Valhalla)'}
          </button>

          {/* Recherche Géocodage Souverain 58 Wilayas */}
          <div style={{ position: 'relative' }}>
            <input
              type="search"
              value={geoQuery}
              onChange={(e) => {
                void handleSearchWilaya(e.target.value);
              }}
              placeholder={locale === 'ar' ? 'بحث ولاية (16، وهران...)' : 'Rechercher Wilaya / Pôle...'}
              aria-label="Rechercher une wilaya algérienne"
              style={{
                padding: '6px 10px',
                borderRadius: 'var(--df-radius-sm)',
                border: '1px solid var(--df-border-subtle)',
                fontSize: '12px',
                width: '190px',
                backgroundColor: 'var(--df-bg-surface-2)',
                color: 'var(--df-text-main)',
              }}
            />
            {geoResults.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: '4px',
                  backgroundColor: 'var(--df-bg-surface-1)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  zIndex: 30,
                  boxShadow: 'var(--df-shadow-md)',
                }}
              >
                {geoResults.map((m) => (
                  <button
                    key={`${m.wilayaCode}-${m.nameFr}`}
                    type="button"
                    onClick={() => {
                      setFocusLocation({ lat: m.lat, lon: m.lon, zoom: 10.5 });
                      setGeoQuery(`${m.wilayaCode} — ${locale === 'ar' ? m.nameAr : m.nameFr}`);
                      setGeoResults([]);
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '6px 10px',
                      fontSize: '12px',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--df-text-main)',
                      cursor: 'pointer',
                    }}
                  >
                    <strong>{String(m.wilayaCode).padStart(2, '0')}</strong> · {locale === 'ar' ? m.nameAr : m.nameFr}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', color: 'var(--df-text-muted)', fontWeight: 500 }}>
            {locale === 'ar' ? 'المستوى التقني :' : locale === 'en' ? 'Telemetry Tier:' : 'Palier Matériel :'}
          </span>
          {(['ALL', TelemetryTier.MODE_2_CAN_J1939, TelemetryTier.MODE_1_GNSS, TelemetryTier.MODE_0_DECLARATIVE] as const).map(
            (tier) => {
              const isSelected = filterTier === tier;
              return (
                <button
                  key={tier}
                  onClick={() => setFilterTier(tier)}
                  aria-pressed={isSelected}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 'var(--df-radius-sm)',
                    fontSize: '12px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    border: isSelected ? '1px solid var(--df-accent-blue)' : '1px solid var(--df-border-subtle)',
                    backgroundColor: isSelected ? 'var(--df-accent-blue-subtle)' : 'var(--df-bg-surface-1)',
                    color: isSelected ? 'var(--df-accent-blue)' : 'var(--df-text-secondary)',
                  }}
                >
                  {getTierLabel(tier)}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Rendu Cartographique Vectoriel Souverain */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: selectedVehicle ? '2fr 1fr' : '1fr',
          gap: '16px',
          flex: 1,
          minHeight: '480px',
        }}
      >
        <div
          style={{
            position: 'relative',
            backgroundColor: '#0F172A',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #334155',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
          }}
        >
          {/* Header Map */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', zIndex: 10 }}>
            <div>
              <div style={{ color: '#38BDF8', fontSize: '12px', fontWeight: 600, letterSpacing: '0.05em' }}>
                {locale === 'ar'
                  ? 'خريطة سيادية · شبكة المحاور اللوجستية للـ 58 ولاية'
                  : locale === 'en'
                  ? 'SOVEREIGN MAPLIBRE · 58 WILAYAS LOGISTIC NETWORK'
                  : 'MAPLIBRE SOUVERAINE · RÉSEAU ROUTIER ALGORITHMIQUE DES 58 WILAYAS'}
              </div>
              <h3 style={{ color: '#F8FAFC', margin: '4px 0 0 0', fontSize: '18px' }}>
                {getCorridorName(activeCorridor)}
              </h3>
              <div style={{ color: '#94A3B8', fontSize: '12px', marginTop: '2px' }}>
                {locale === 'ar' ? 'المسافة :' : locale === 'en' ? 'Length:' : 'Longueur :'}{' '}
                <bdi dir="ltr" className="df-number-isolated">
                  {formatNumber(valhallaRoute ? valhallaRoute.distanceKm : activeCorridor.lengthKm, locale)} km
                </bdi>{' '}
                · {locale === 'ar' ? 'المخاطر المناخية :' : locale === 'en' ? 'Climate Risk:' : 'Risque :'}{' '}
                {getRiskLabel(activeCorridor.climateRisk)}
                {valhallaRoute && (
                  <span style={{ color: '#34D399', marginLeft: '8px' }}>
                    · D+ {valhallaRoute.elevationProfile.ascentM} m · Pente max {valhallaRoute.elevationProfile.maxGradientPct}% ({valhallaRoute.routingSource})
                  </span>
                )}
              </div>
              {routeError && (
                <div style={{ color: '#FCA5A5', fontSize: '11px', marginTop: '4px' }}>{routeError}</div>
              )}
            </div>

            <span
              style={{
                backgroundColor: '#1E293B',
                color: '#10B981',
                padding: '4px 10px',
                borderRadius: '20px',
                fontSize: '11px',
                fontWeight: 600,
                border: '1px solid #059669',
              }}
            >
              {locale === 'ar'
                ? '100% دون اتصال · القانون 18-07'
                : locale === 'en'
                ? '100% Offline · Law 18-07 ANPDP'
                : '100% Hors-Ligne · Loi 18-07 ANPDP'}
            </span>
          </div>

          {/* Carte MapLibre PMTiles réelle avec repli schématique automatique si archive absente */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              flex: 1,
              minHeight: '340px',
              margin: '14px 0',
              background: '#0B1120',
              borderRadius: '8px',
              border: '1px solid #1E293B',
              overflow: 'hidden',
            }}
          >
            {!pmtilesFallback ? (
              <SovereignMapLibre
                vehicles={telemetryVehicles}
                selectedVehicle={selectedVehicle ? toTelemetryState(selectedVehicle) : undefined}
                onSelectVehicle={(id) => {
                  const found = filteredVehicles.find((v) => v.id === id);
                  if (found) handleSelect(found);
                }}
                geofences={[]}
                corridors={corridorOverlays}
                activeRoutePoints={valhallaRoute?.polylinePoints}
                focusLocation={focusLocation}
                onFallbackRequested={() => setPmtilesFallback(true)}
              />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', position: 'relative', marginTop: '60px' }}>
                  <div
                    style={{
                      position: 'absolute',
                      top: '50%',
                      left: '5%',
                      right: '5%',
                      height: '3px',
                      backgroundColor: '#0284C7',
                      zIndex: 1,
                      transform: 'translateY(-50%)',
                    }}
                  />
                  {activeCorridor.keyStops.map((stop, i) => (
                    <div key={stop} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', zIndex: 2 }}>
                      <div
                        style={{
                          width: '14px',
                          height: '14px',
                          borderRadius: '50%',
                          backgroundColor: i === 0 || i === activeCorridor.keyStops.length - 1 ? '#38BDF8' : '#64748B',
                          border: '2px solid #0F172A',
                        }}
                      />
                      <span style={{ color: '#E2E8F0', fontSize: '11px', fontWeight: 500, whiteSpace: 'nowrap' }}>
                        {stop.split(' ')[0]}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '24px' }}>
                  {filteredVehicles.map((v) => {
                    const badge = getTierBadge(v.telemetryTier);
                    const isCurrent = selectedVehicle?.id === v.id;
                    return (
                      <div
                        key={v.id}
                        onClick={() => handleSelect(v)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          backgroundColor: isCurrent ? '#0369A1' : '#1E293B',
                          border: isCurrent ? '2px solid #38BDF8' : '1px solid #334155',
                          cursor: 'pointer',
                        }}
                      >
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: v.hasCusumAlert ? '#EF4444' : v.speedKmh > 0 ? '#10B981' : '#F59E0B',
                          }}
                        />
                        <div>
                          <div style={{ color: '#F8FAFC', fontSize: '12px', fontWeight: 600 }}>{v.plate}</div>
                          <div style={{ color: '#94A3B8', fontSize: '10px' }}>
                            {v.wilayaName} · {v.speedKmh} km/h
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '9px',
                            fontWeight: 700,
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: badge.bg,
                            color: badge.color,
                          }}
                        >
                          {v.telemetryTier === TelemetryTier.MODE_2_CAN_J1939 ? 'CAN' : v.telemetryTier === TelemetryTier.MODE_1_GNSS ? 'GPS' : 'M0'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Footer Map */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '1px solid #1E293B',
              paddingTop: '10px',
              fontSize: '12px',
              color: '#64748B',
            }}
          >
            <span>
              {locale === 'ar'
                ? 'طوبوغرافيا فالهالا: تعويض ديناميكي للانحدار والارتفاع نشط'
                : locale === 'en'
                ? 'Valhalla Topography: Dynamic slope & altitude compensation active'
                : 'Topographie Valhalla : Compensation dynamique de pente & altitude active'}
            </span>
            <span>
              <bdi dir="ltr" className="df-number-isolated font-mono">{formatNumber(filteredVehicles.length, locale)}</bdi>{' '}
              {locale === 'ar' ? 'مركبة مراقبة' : locale === 'en' ? 'monitored vehicle(s)' : 'véhicule(s) supervisé(s)'}
            </span>
          </div>
        </div>

        {/* Tiroir d'Inspection Tactique du Véhicule Sélectionné */}
        {selectedVehicle && (
          <div
            style={{
              backgroundColor: 'var(--df-bg-surface-1)',
              borderRadius: 'var(--df-radius-lg)',
              border: '1px solid var(--df-border-subtle)',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: 'var(--df-shadow-md)',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '16px', color: 'var(--df-text-main)' }}>
                    <bdi dir="ltr" className="df-number-isolated font-mono">{selectedVehicle.plate}</bdi>
                  </h4>
                  <div style={{ fontSize: '13px', color: 'var(--df-text-secondary)', marginTop: '2px' }}>
                    {selectedVehicle.brandModel}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedVehicle(null)}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '18px',
                    color: 'var(--df-text-muted)',
                    cursor: 'pointer',
                  }}
                  aria-label={t('common.actions.close')}
                >
                  &times;
                </button>
              </div>

              <div style={{ marginTop: '12px' }}>
                {(() => {
                  const b = getTierBadge(selectedVehicle.telemetryTier);
                  return (
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '4px 10px',
                        borderRadius: 'var(--df-radius-xs)',
                        backgroundColor: b.bg,
                        color: b.color,
                        border: `1px solid ${b.border}`,
                        fontSize: '11px',
                        fontWeight: 600,
                      }}
                    >
                      {b.label}
                    </span>
                  );
                })()}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '16px' }}>
                <div style={{ backgroundColor: 'var(--df-bg-surface-2)', padding: '10px', borderRadius: 'var(--df-radius-sm)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>
                    {locale === 'ar' ? 'السائق (القانون 18-07)' : locale === 'en' ? 'Driver (Law 18-07)' : 'Chauffeur (Loi 18-07)'}
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--df-text-main)' }}>
                    <bdi dir="ltr" className="df-number-isolated font-mono">{selectedVehicle.driverPseudonym}</bdi>
                  </div>
                </div>

                <div style={{ backgroundColor: 'var(--df-bg-surface-2)', padding: '10px', borderRadius: 'var(--df-radius-sm)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>
                    {locale === 'ar' ? 'موقع الولاية' : locale === 'en' ? 'Wilaya Position' : 'Position Wilaya'}
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--df-text-main)' }}>
                    {selectedVehicle.wilayaName} (<bdi dir="ltr" className="df-number-isolated font-mono">{selectedVehicle.wilayaCode}</bdi>)
                  </div>
                </div>

                <div style={{ backgroundColor: 'var(--df-bg-surface-2)', padding: '10px', borderRadius: 'var(--df-radius-sm)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>
                    {locale === 'ar' ? 'عمر الزيت المتبقي' : locale === 'en' ? 'Remaining Oil RUL' : 'RUL Huile Restant'}
                  </div>
                  <div className="df-mono" style={{ fontSize: '13px', fontWeight: 700, color: selectedVehicle.oilRulRemainingKm < 5000 ? 'var(--df-status-danger)' : 'var(--df-status-ok)' }}>
                    <bdi dir="ltr" className="df-number-isolated">{formatNumber(selectedVehicle.oilRulRemainingKm, locale)}</bdi> {t('common.units.km')}
                  </div>
                </div>

                <div style={{ backgroundColor: 'var(--df-bg-surface-2)', padding: '10px', borderRadius: 'var(--df-radius-sm)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>
                    {locale === 'ar' ? 'انحدار الطريق (فالهالا)' : locale === 'en' ? 'Valhalla Road Grade' : 'Pente Valhalla'}
                  </div>
                  <div className="df-mono" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--df-text-main)' }}>
                    <bdi dir="ltr" className="df-number-isolated">{selectedVehicle.roadGradePercent}%</bdi>
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: '16px',
                  padding: '12px',
                  borderRadius: 'var(--df-radius-sm)',
                  backgroundColor: selectedVehicle.hasCusumAlert ? 'var(--df-status-danger-bg)' : 'var(--df-status-ok-bg)',
                  border: `1px solid ${selectedVehicle.hasCusumAlert ? 'var(--df-status-danger-border)' : 'var(--df-status-ok-border)'}`,
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 600, color: selectedVehicle.hasCusumAlert ? 'var(--df-status-danger-text)' : 'var(--df-status-ok-text)' }}>
                  {selectedVehicle.hasCusumAlert
                    ? (locale === 'ar' ? 'تنبيه CUSUM: اكتشاف انخفاض غير عادي' : locale === 'en' ? 'CUSUM Alert: Abnormal drop detected' : 'Alerte CUSUM : Baisse anormale détectée')
                    : (locale === 'ar' ? 'تتبع الوقود: سلامة مطابقة' : locale === 'en' ? 'Fuel Traceability: Integrity compliant' : 'Traçabilité Carburant : Intégrité conforme')}
                </div>
                <div style={{ fontSize: '11px', color: selectedVehicle.hasCusumAlert ? 'var(--df-status-danger-text)' : 'var(--df-status-ok-text)', marginTop: '4px' }}>
                  {selectedVehicle.telemetryTier === TelemetryTier.MODE_0_DECLARATIVE
                    ? (locale === 'ar' ? 'المستوى 0: مراقبة مطابقة وصولات نفطال وعداد فالهالا.' : locale === 'en' ? 'Tier 0: Verification via Naftal receipts and Valhalla odometer.' : 'Mode 0 : Contrôle par réconciliation des tickets Naftal et odomètre Valhalla.')
                    : (locale === 'ar' ? `تعويض الميلان نشط لمنحدر ${selectedVehicle.roadGradePercent}%. تم استبعاد الإنذارات الكاذبة.` : locale === 'en' ? `Grade compensation active for ${selectedVehicle.roadGradePercent}% slope. Sloshing false positives eliminated.` : `Compensation d'assiette active pour pente de ${selectedVehicle.roadGradePercent}%. Faux positifs de ballottement éliminés.`)}
                </div>
              </div>
            </div>

            <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <a
                href={`/digital-twin?assetId=${selectedVehicle.id}`}
                style={{
                  display: 'block',
                  textAlign: 'center',
                  padding: '9px 14px',
                  borderRadius: 'var(--df-radius-sm)',
                  backgroundColor: 'var(--df-accent-blue)',
                  color: 'var(--df-text-on-accent)',
                  fontWeight: 600,
                  fontSize: '13px',
                  textDecoration: 'none',
                }}
              >
                {locale === 'ar' ? 'فتح في التوأم الرقمي 5.0' : locale === 'en' ? 'Open in Digital Twin 5.0' : 'Ouvrir dans Jumeau Numérique 5.0'}
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
