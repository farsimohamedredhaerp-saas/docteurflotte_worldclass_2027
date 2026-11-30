'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { DBC_CAN_DEFINITIONS, decodeRawCanFrame } from '@/lib/api-maintenance-40';
import { AuthClient } from '@/lib/api-auth';
import { useDemoMode } from '@/context/DemoModeContext';
import { useMaintenance } from '../../context/MaintenanceContext';

type InspectorMode = 'LIVE_STREAM' | 'COMMISSIONING' | 'INSIGHTS' | 'SANDBOX';

interface DiagnosticsInsightsResponse {
  dataHealth: { frameCount7d: number; gpsCoveragePct: number; engineBusCoveragePct: number; overallScorePct: number; statusLabel: string };
  sensorIntegrityWarnings: string[];
  correlations: Array<{ correlationCode: string; componentDomain: string; classification: string; status: string; confidencePct: number }>;
  incidentTimeline: Array<{ timestamp: string; speedKmh: number | null; engineRpm: number | null; coolantTempC: number | null; engineLoadPct: number | null; dtcCodes: string[] }>;
}

interface CommissioningCheckItem {
  key: string;
  label: string;
  passed: boolean;
  measuredValue: string;
  detail: string;
}
interface DtcDiagnosisItem {
  code: string;
  titleFr: string;
  severity: 'CRITICAL_IMMOBILIZATION' | 'PROACTIVE_WARNING' | 'INFO';
  recommendedAction: string;
  matchedParts: Array<{ partNumber: string; designation: string; quantityInStock: number; unitCostDzd: number }>;
}

interface CommissioningCheckResponse {
  overallStatus: 'CERTIFIED' | 'PARTIAL' | 'NOT_READY';
  scorePct: number;
  lastFrameAt: string | null;
  checks: CommissioningCheckItem[];
}
type InspectorProtocol = 'OBD2' | 'J1939' | 'UNIVERSAL_JSON';

interface LiveTelemetryFrameItem {
  timestamp: string;
  sourceProvider: string;
  protocolHint: string;
  speedKmh: number | null;
  ignitionOn: boolean | null;
  engineState: string | null;
  engineRpm: number | null;
  coolantTempC: number | null;
  oilPressureKpa: number | null;
  fuelLevelPct: number | null;
  batteryMv: number | null;
  odometerKm: number | null;
  odometerDeltaKm: number | null;
  dtcCodes: string[];
}

const OBD2_PRESETS = [
  { id: '0x0C', label: 'Mode 01 ? PID 0x0C ? R?gime Moteur (RPM)', sampleHex: '04 41 0C 1A F8' },
  { id: '0x05', label: 'Mode 01 ? PID 0x05 ? Temp?rature Eau Moteur', sampleHex: '03 41 05 82' },
  { id: '0x2F', label: 'Mode 01 ? PID 0x2F ? Niveau Carburant (%)', sampleHex: '03 41 2F A6' },
  { id: '0x42', label: 'Mode 01 ? PID 0x42 ? Tension Batterie (V)', sampleHex: '04 41 42 36 B0' },
  { id: '0x43', label: 'Mode 03 ? 0x43 ? Codes D?faut DTC (P/C/B/U)', sampleHex: '43 00 87 01 33 C1 23' },
];

const UNIVERSAL_JSON_SAMPLE = JSON.stringify(
  { rpm: 2150, coolantTemp: 89, fuelLevel: 64.5, odometer: 600400000, power: 14.1, dtcs: 'P0087' },
  null,
  2
);

function decodeObd2Client(hexPayload: string) {
  const cleanHex = hexPayload.replace(/[^0-9a-fA-F]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i + 1 < cleanHex.length; i += 2) bytes.push(parseInt(cleanHex.slice(i, i + 2), 16));
  if (bytes.length < 2) return [];
  const startIdx = bytes[0] <= 0x07 && (bytes[1] === 0x41 || bytes[1] === 0x43) ? 1 : 0;
  const service = bytes[startIdx];
  if (service === 0x41 && bytes.length >= startIdx + 3) {
    const pid = bytes[startIdx + 1], A = bytes[startIdx + 2] ?? 0, B = bytes[startIdx + 3] ?? 0;
    const pidHex = `PID 0x${pid.toString(16).toUpperCase().padStart(2, '0')}`;
    switch (pid) {
      case 0x05: return [{ signal: 'Temp?rature Eau (OBD-II)', code: pidHex, raw: String(A), value: String(A - 40), unit: '?C' }];
      case 0x0c: return [{ signal: 'R?gime Moteur (OBD-II)', code: pidHex, raw: String((A * 256) + B), value: (((A * 256) + B) / 4).toFixed(1), unit: 'rpm' }];
      case 0x2f: return [{ signal: 'Niveau Carburant', code: pidHex, raw: String(A), value: ((A * 100) / 255).toFixed(1), unit: '%' }];
      case 0x42: return [{ signal: 'Tension Batterie', code: pidHex, raw: String((A * 256) + B), value: (((A * 256) + B) / 1000).toFixed(2), unit: 'V' }];
      default: return [{ signal: 'PID OBD-II g?n?rique', code: pidHex, raw: String(A), value: String(A), unit: 'raw' }];
    }
  }
  if (service === 0x43) {
    const prefixes = ['P', 'C', 'B', 'U'];
    const rows: Array<{ signal: string; code: string; raw: string; value: string; unit: string }> = [];
    for (let i = startIdx + 1; i + 1 < bytes.length; i += 2) {
      const b1 = bytes[i], b2 = bytes[i + 1];
      if (b1 === 0 && b2 === 0) continue;
      const dtc = `${prefixes[(b1 >> 6) & 3]}${(b1 >> 4) & 3}${(b1 & 15).toString(16).toUpperCase()}${((b2 >> 4) & 15).toString(16).toUpperCase()}${(b2 & 15).toString(16).toUpperCase()}`;
      rows.push({ signal: 'Code D?faut OBD-II', code: 'Mode 03', raw: `${b1.toString(16)} ${b2.toString(16)}`, value: dtc, unit: 'DTC' });
    }
    return rows;
  }
  return [];
}

export function DbcFrameInspector() {
  const { fleet } = useMaintenance();
  const { isDemoMode } = useDemoMode();
  const [mode, setMode] = useState<InspectorMode>('LIVE_STREAM');
  const [selectedAssetId, setSelectedAssetId] = useState<string>('');
  const [liveFrames, setLiveFrames] = useState<LiveTelemetryFrameItem[]>([]);
  const [isLoadingLive, setIsLoadingLive] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [commissioning, setCommissioning] = useState<CommissioningCheckResponse | null>(null);
  const [isLoadingCommissioning, setIsLoadingCommissioning] = useState<boolean>(false);
  const [dtcDiagnosis, setDtcDiagnosis] = useState<DtcDiagnosisItem[]>([]);
  const [insights, setInsights] = useState<DiagnosticsInsightsResponse | null>(null);
  const [isLoadingInsights, setIsLoadingInsights] = useState<boolean>(false);

  const [protocol, setProtocol] = useState<InspectorProtocol>('OBD2');
  const [selectedDbcFrameHex, setSelectedDbcFrameHex] = useState<string>(DBC_CAN_DEFINITIONS[0]?.frameIdHex || '0x18FEEE00');
  const [j1939Payload, setJ1939Payload] = useState<string>('5C 40 82 00 00 00 00 00');
  const [selectedObdPreset, setSelectedObdPreset] = useState<string>(OBD2_PRESETS[0].id);
  const [obdPayload, setObdPayload] = useState<string>(OBD2_PRESETS[0].sampleHex);
  const [universalJson, setUniversalJson] = useState<string>(UNIVERSAL_JSON_SAMPLE);

  useEffect(() => {
    if (!selectedAssetId && fleet.length > 0) setSelectedAssetId(fleet[0].id);
  }, [fleet, selectedAssetId]);

  const fetchLiveFrames = useCallback(async () => {
    if (isDemoMode || !selectedAssetId) {
      setLiveFrames([]);
      return;
    }
    const token = AuthClient.getSession().token;
    if (!token) return;
    setIsLoadingLive(true);
    setLiveError(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const res = await fetch(`${apiUrl}/maintenance/live-frames?assetId=${encodeURIComponent(selectedAssetId)}&limit=10`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Impossible de charger les trames t?l?m?triques.');
      const data = await res.json();
      setLiveFrames(Array.isArray(data.frames) ? data.frames : []);
    } catch (err: unknown) {
      setLiveError(err instanceof Error ? err.message : 'Erreur chargement trames.');
      setLiveFrames([]);
    } finally {
      setIsLoadingLive(false);
    }
  }, [isDemoMode, selectedAssetId]);

  const fetchCommissioning = useCallback(async () => {
    if (isDemoMode || !selectedAssetId) { setCommissioning(null); return; }
    const token = AuthClient.getSession().token;
    if (!token) return;
    setIsLoadingCommissioning(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const res = await fetch(`${apiUrl}/maintenance/commissioning-check?assetId=${encodeURIComponent(selectedAssetId)}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setCommissioning(await res.json());
    } finally {
      setIsLoadingCommissioning(false);
    }
  }, [isDemoMode, selectedAssetId]);

  const fetchInsights = useCallback(async () => {
    if (isDemoMode || !selectedAssetId) { setInsights(null); return; }
    const token = AuthClient.getSession().token;
    if (!token) return;
    setIsLoadingInsights(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const res = await fetch(apiUrl + '/maintenance/diagnostics-insights?assetId=' + encodeURIComponent(selectedAssetId), { headers: { Authorization: 'Bearer ' + token } });
      if (res.ok) setInsights(await res.json());
    } finally {
      setIsLoadingInsights(false);
    }
  }, [isDemoMode, selectedAssetId]);

  useEffect(() => {
    if (mode === 'LIVE_STREAM') fetchLiveFrames();
    else if (mode === 'COMMISSIONING') fetchCommissioning();
    else if (mode === 'INSIGHTS') fetchInsights();
  }, [mode, fetchLiveFrames, fetchCommissioning, fetchInsights]);

  const decodedJ1939 = useMemo(() => decodeRawCanFrame(selectedDbcFrameHex, j1939Payload), [selectedDbcFrameHex, j1939Payload]);
  const decodedObd2 = useMemo(() => decodeObd2Client(obdPayload), [obdPayload]);
  const decodedUniversal = useMemo(() => {
    try {
      return Object.entries(JSON.parse(universalJson) as Record<string, unknown>).map(([k, v]) => ({
        signal: k, code: k, raw: String(v), value: String(v), unit: '?',
      }));
    } catch { return null; }
  }, [universalJson]);

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
    border: active ? '1px solid var(--df-brand-primary)' : '1px solid var(--df-border-subtle)',
    background: active ? 'var(--df-brand-glow)' : 'var(--df-bg-surface-2)',
    color: active ? 'var(--df-brand-primary)' : 'var(--df-text-secondary)',
  });

  const activeDtcCodes = useMemo(() => {
    const codes = new Set<string>();
    if (mode === 'LIVE_STREAM') {
      liveFrames.forEach((f) => f.dtcCodes.forEach((c) => codes.add(c)));
    } else if (mode === 'SANDBOX' && protocol === 'OBD2') {
      decodedObd2.filter((r) => r.unit === 'DTC').forEach((r) => codes.add(r.value));
    }
    return Array.from(codes);
  }, [mode, protocol, liveFrames, decodedObd2]);

  useEffect(() => {
    if (isDemoMode || activeDtcCodes.length === 0) { setDtcDiagnosis([]); return; }
    const token = AuthClient.getSession().token;
    if (!token) return;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    fetch(`${apiUrl}/maintenance/dtc-diagnosis?codes=${encodeURIComponent(activeDtcCodes.join(','))}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => (r.ok ? r.json() : [])).then((d) => setDtcDiagnosis(Array.isArray(d) ? d : [])).catch(() => setDtcDiagnosis([]));
  }, [isDemoMode, activeDtcCodes]);

  return (
    <div style={{ background: 'var(--df-bg-surface-1)', border: '1px solid var(--df-border-subtle)', borderRadius: 'var(--df-radius-lg)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--df-text-main)', margin: 0 }}>
            Inspecteur T?l?m?trique Temps R?el &amp; Laboratoire Multi-Protocole
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--df-text-secondary)', margin: '3px 0 0 0' }}>
            Consultez les derni?res trames r?elles re?ues de vos v?hicules (Traccar / flespi / OBD-II / J1939) ou testez une trame brute manuellement.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={() => setMode('LIVE_STREAM')} style={tabStyle(mode === 'LIVE_STREAM')}>
            Flux Temps R?el V?hicule
          </button>
          <button type="button" onClick={() => setMode('COMMISSIONING')} style={tabStyle(mode === 'COMMISSIONING')}>
            Recette Installation (60 s)
          </button>
          <button type="button" onClick={() => setMode('INSIGHTS')} style={tabStyle(mode === 'INSIGHTS')}>
            Qualité Donnée &amp; Boîte Noire
          </button>
          <button type="button" onClick={() => setMode('SANDBOX')} style={tabStyle(mode === 'SANDBOX')}>
            Laboratoire Manuel (OBD-II / J1939 / JSON)
          </button>
        </div>
      </div>

      {mode === 'INSIGHTS' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <select value={selectedAssetId} onChange={(e) => setSelectedAssetId(e.target.value)} style={{ background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-text-main)', fontSize: '12.5px', padding: '6px 10px', minWidth: '240px' }}>
              {fleet.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} — {v.make} {v.model}</option>)}
            </select>
            <button type="button" onClick={fetchInsights} disabled={isLoadingInsights} style={tabStyle(true)}>
              {isLoadingInsights ? 'Analyse...' : 'Actualiser l’analyse'}
            </button>
          </div>
          {insights ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Score Qualité Donnée (7j)</div>
                  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '20px', fontWeight: 800, color: insights.dataHealth.overallScorePct >= 70 ? 'var(--df-status-ok)' : 'var(--df-status-warning)' }}>{insights.dataHealth.overallScorePct}%</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--df-text-secondary)' }}>{insights.dataHealth.statusLabel}</div>
                </div>
                <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Couverture GPS / Bus Moteur</div>
                  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '15px', fontWeight: 700, color: 'var(--df-text-main)', marginTop: '4px' }}>
                    GPS {insights.dataHealth.gpsCoveragePct}% · OBD/CAN {insights.dataHealth.engineBusCoveragePct}%
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--df-text-muted)', marginTop: '4px' }}>{insights.dataHealth.frameCount7d} trames analysées</div>
                </div>
                <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Corrélations Gate 3 actives</div>
                  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '20px', fontWeight: 800, color: 'var(--df-brand-primary)' }}>{insights.correlations.length}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--df-text-muted)' }}>Faisceaux d’indices confirmés</div>
                </div>
              </div>
              {insights.sensorIntegrityWarnings.map((w, idx) => (
                <div key={idx} style={{ background: 'var(--df-status-warning-bg)', color: 'var(--df-status-warning)', padding: '10px 12px', borderRadius: '6px', fontSize: '12.5px', fontWeight: 600 }}>{w}</div>
              ))}
              {insights.correlations.length > 0 && (
                <div style={{ fontSize: '12px', color: 'var(--df-text-secondary)' }}>
                  <strong>Corrélations :</strong> {insights.correlations.map((c) => c.correlationCode + ' (' + c.componentDomain + ' · ' + c.confidencePct + '% · ' + c.status + ')').join(' | ')}
                </div>
              )}
              {insights.incidentTimeline.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--df-border-medium)', color: 'var(--df-text-muted)' }}>
                        <th style={{ padding: '6px 10px' }}>Boîte Noire — Heure</th>
                        <th style={{ padding: '6px 10px' }}>Vitesse</th>
                        <th style={{ padding: '6px 10px' }}>RPM</th>
                        <th style={{ padding: '6px 10px' }}>Temp. Eau</th>
                        <th style={{ padding: '6px 10px' }}>Charge</th>
                        <th style={{ padding: '6px 10px' }}>DTCs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights.incidentTimeline.map((p, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                          <td style={{ padding: '6px 10px', fontFamily: "'JetBrains Mono', monospace" }}>{new Date(p.timestamp).toLocaleTimeString('fr-FR')}</td>
                          <td style={{ padding: '6px 10px', fontFamily: "'JetBrains Mono', monospace" }}>{p.speedKmh ?? '--'} km/h</td>
                          <td style={{ padding: '6px 10px', fontFamily: "'JetBrains Mono', monospace" }}>{p.engineRpm ?? '--'}</td>
                          <td style={{ padding: '6px 10px', fontFamily: "'JetBrains Mono', monospace" }}>{p.coolantTempC != null ? p.coolantTempC + ' °C' : '--'}</td>
                          <td style={{ padding: '6px 10px', fontFamily: "'JetBrains Mono', monospace" }}>{p.engineLoadPct != null ? p.engineLoadPct + ' %' : '--'}</td>
                          <td style={{ padding: '6px 10px', fontFamily: "'JetBrains Mono', monospace", color: p.dtcCodes.length ? 'var(--df-status-critical)' : 'var(--df-text-muted)' }}>{p.dtcCodes.join(', ') || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </> 
          ) : (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--df-text-muted)', fontSize: '13px' }}>
              {isLoadingInsights ? 'Analyse qualité et boîte noire en cours...' : 'Sélectionnez un actif réel pour afficher le score de qualité et la boîte noire.'}
            </div>
          )}
        </div>
      ) : mode === 'COMMISSIONING' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <select value={selectedAssetId} onChange={(e) => setSelectedAssetId(e.target.value)} style={{ background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-text-main)', fontSize: '12.5px', padding: '6px 10px', minWidth: '240px' }}>
              {fleet.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} ? {v.make} {v.model}</option>)}
            </select>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {commissioning && (
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '6px', background: commissioning.overallStatus === 'CERTIFIED' ? 'var(--df-status-ok-bg)' : 'var(--df-status-warning-bg)', color: commissioning.overallStatus === 'CERTIFIED' ? 'var(--df-status-ok)' : 'var(--df-status-warning)' }}>
                  Recette : {commissioning.scorePct}% ({commissioning.overallStatus})
                </span>
              )}
              <button type="button" onClick={fetchCommissioning} disabled={isLoadingCommissioning} style={tabStyle(true)}>
                {isLoadingCommissioning ? 'V?rification...' : 'Relancer la recette'}
              </button>
            </div>
          </div>
          {commissioning && commissioning.checks.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
              {commissioning.checks.map((c) => (
                <div key={c.key} style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '12.5px', color: 'var(--df-text-main)' }}>{c.label}</strong>
                    <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: c.passed ? 'var(--df-status-ok-bg)' : 'var(--df-status-critical-bg)', color: c.passed ? 'var(--df-status-ok)' : 'var(--df-status-critical)' }}>
                      {c.passed ? 'OK' : 'MANQUANT'}
                    </span>
                  </div>
                  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '12px', color: 'var(--df-brand-primary)', marginTop: '6px' }}>{c.measuredValue}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--df-text-muted)', marginTop: '4px' }}>{c.detail}</div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--df-text-muted)', fontSize: '13px' }}>
              {isLoadingCommissioning ? 'Contr?le des 6 signaux vitaux en cours...' : 'S?lectionnez un actif r?el pour lancer la recette d?installation.'}
            </div>
          )}
        </div>
      ) : mode === 'LIVE_STREAM' ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 280px' }}>
              <label style={{ fontSize: '12px', color: 'var(--df-text-muted)', whiteSpace: 'nowrap' }}>V?hicule inspect? :</label>
              <select
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                style={{ background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-text-main)', fontSize: '12.5px', padding: '6px 10px', minWidth: '240px' }}
              >
                {fleet.map((v) => (
                  <option key={v.id} value={v.id}>{v.registrationNumber} ? {v.make} {v.model}</option>
                ))}
              </select>
            </div>
            <button type="button" onClick={fetchLiveFrames} disabled={isLoadingLive} style={tabStyle(true)}>
              {isLoadingLive ? 'Actualisation...' : 'Actualiser le flux'}
            </button>
          </div>

          {liveError && <div style={{ color: 'var(--df-status-critical)', fontSize: '12.5px', fontWeight: 600 }}>{liveError}</div>}

          {isLoadingLive ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--df-text-muted)', fontSize: '13px' }}>Lecture des trames t?l?m?triques en cours...</div>
          ) : liveFrames.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', color: 'var(--df-text-secondary)', fontSize: '13px' }}>
              Aucune trame t?l?m?trique re?ue pour ce v?hicule pour le moment. D?s que le bo?tier enverra des donn?es via Traccar ou flespi, elles appara?tront ici automatiquement.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--df-border-medium)', color: 'var(--df-text-muted)' }}>
                    <th style={{ padding: '8px 10px' }}>Horodatage</th>
                    <th style={{ padding: '8px 10px' }}>Protocole / Source</th>
                    <th style={{ padding: '8px 10px' }}>RPM</th>
                    <th style={{ padding: '8px 10px' }}>Temp. Eau</th>
                    <th style={{ padding: '8px 10px' }}>Carburant</th>
                    <th style={{ padding: '8px 10px' }}>Odom?tre CAN / GPS</th>
                    <th style={{ padding: '8px 10px' }}>Codes DTC</th>
                  </tr>
                </thead>
                <tbody>
                  {liveFrames.map((f, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                      <td style={{ padding: '9px 10px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-text-main)' }}>{new Date(f.timestamp).toLocaleString('fr-FR')}</td>
                      <td style={{ padding: '9px 10px', color: 'var(--df-brand-primary)', fontWeight: 600 }}>{f.protocolHint}</td>
                      <td style={{ padding: '9px 10px', fontFamily: "'JetBrains Mono', monospace" }}>{f.engineRpm ?? '--'}</td>
                      <td style={{ padding: '9px 10px', fontFamily: "'JetBrains Mono', monospace", color: (f.coolantTempC ?? 0) > 100 ? 'var(--df-status-critical)' : 'var(--df-status-ok)' }}>{f.coolantTempC != null ? `${f.coolantTempC} ?C` : '--'}</td>
                      <td style={{ padding: '9px 10px', fontFamily: "'JetBrains Mono', monospace" }}>{f.fuelLevelPct != null ? `${f.fuelLevelPct} %` : '--'}</td>
                      <td style={{ padding: '9px 10px', fontFamily: "'JetBrains Mono', monospace" }}>
                        {f.odometerKm != null ? `${f.odometerKm.toLocaleString('fr-FR')} km` : '--'}
                        {f.odometerDeltaKm != null && Math.abs(f.odometerDeltaKm) > 1 ? <span style={{ marginLeft: '6px', fontSize: '11px', color: 'var(--df-status-warning)' }}>({f.odometerDeltaKm > 0 ? '+' : ''}{f.odometerDeltaKm} km)</span> : null}
                      </td>
                      <td style={{ padding: '9px 10px', fontFamily: "'JetBrains Mono', monospace", color: f.dtcCodes.length > 0 ? 'var(--df-status-critical)' : 'var(--df-text-muted)' }}>
                        {f.dtcCodes.length > 0 ? f.dtcCodes.join(', ') : 'Aucun'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setProtocol('OBD2')} style={tabStyle(protocol === 'OBD2')}>OBD-II (ISO 15765-4)</button>
            <button type="button" onClick={() => setProtocol('J1939')} style={tabStyle(protocol === 'J1939')}>SAE J1939 / .DBC</button>
            <button type="button" onClick={() => setProtocol('UNIVERSAL_JSON')} style={tabStyle(protocol === 'UNIVERSAL_JSON')}>JSON Universel (200+ marques)</button>
          </div>
          {protocol === 'OBD2' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
              <select value={selectedObdPreset} onChange={(e) => { setSelectedObdPreset(e.target.value); const p = OBD2_PRESETS.find((x) => x.id === e.target.value); if (p) setObdPayload(p.sampleHex); }} style={{ background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-text-main)', fontSize: '12.5px', padding: '7px 10px', fontFamily: "'JetBrains Mono', monospace" }}>
                {OBD2_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <input type="text" value={obdPayload} onChange={(e) => setObdPayload(e.target.value)} style={{ background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-status-ok)', fontSize: '12.5px', padding: '7px 10px', fontFamily: "'JetBrains Mono', monospace" }} />
            </div>
          )}
          {protocol === 'J1939' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
              <select value={selectedDbcFrameHex} onChange={(e) => setSelectedDbcFrameHex(e.target.value)} style={{ background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-text-main)', fontSize: '12.5px', padding: '7px 10px', fontFamily: "'JetBrains Mono', monospace" }}>
                {DBC_CAN_DEFINITIONS.map((d) => <option key={d.frameIdHex} value={d.frameIdHex}>{d.frameIdHex} ? {d.name}</option>)}
              </select>
              <input type="text" value={j1939Payload} onChange={(e) => setJ1939Payload(e.target.value)} style={{ background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-status-ok)', fontSize: '12.5px', padding: '7px 10px', fontFamily: "'JetBrains Mono', monospace" }} />
            </div>
          )}
          {protocol === 'UNIVERSAL_JSON' && (
            <textarea rows={4} value={universalJson} onChange={(e) => setUniversalJson(e.target.value)} style={{ width: '100%', background: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)', borderRadius: '6px', color: 'var(--df-text-main)', fontSize: '12px', padding: '8px 10px', fontFamily: "'JetBrains Mono', monospace" }} />
          )}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--df-border-medium)', color: 'var(--df-text-muted)' }}>
                  <th style={{ padding: '8px 12px' }}>Signal D?cod?</th>
                  <th style={{ padding: '8px 12px' }}>Identifiant</th>
                  <th style={{ padding: '8px 12px' }}>Brut</th>
                  <th style={{ padding: '8px 12px' }}>Valeur Physique</th>
                  <th style={{ padding: '8px 12px' }}>Unit?</th>
                </tr>
              </thead>
              <tbody>
                {protocol === 'J1939' && decodedJ1939?.signals.map((sig, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--df-text-main)' }}>{sig.name}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-brand-primary)' }}>{sig.spn ?? '--'}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace" }}>{sig.rawValue}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--df-status-ok)' }}>{sig.physicalValue.toFixed(2)}</td>
                    <td style={{ padding: '10px 12px' }}>{sig.unit}</td>
                  </tr>
                ))}
                {protocol === 'OBD2' && decodedObd2.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--df-text-main)' }}>{r.signal}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-brand-primary)' }}>{r.code}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace" }}>{r.raw}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--df-status-ok)' }}>{r.value}</td>
                    <td style={{ padding: '10px 12px' }}>{r.unit}</td>
                  </tr>
                ))}
                {protocol === 'UNIVERSAL_JSON' && (decodedUniversal ? decodedUniversal.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--df-text-main)' }}>{r.signal}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-brand-primary)' }}>{r.code}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace" }}>{r.raw}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--df-status-ok)' }}>{r.value}</td>
                    <td style={{ padding: '10px 12px' }}>{r.unit}</td>
                  </tr>
                )) : <tr><td colSpan={5} style={{ padding: '12px', color: 'var(--df-status-critical)' }}>JSON invalide.</td></tr>)}
              </tbody>
            </table>
          </div>
        </>
      )}
      {dtcDiagnosis.length > 0 && (
        <div style={{ borderTop: '1px solid var(--df-border-subtle)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h3 style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--df-text-main)', margin: 0 }}>
            Diagnostic Atelier &amp; Disponibilit? Pi?ces (Stock R?el)
          </h3>
          {dtcDiagnosis.map((d) => (
            <div key={d.code} style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '13px', color: 'var(--df-text-main)' }}>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-status-critical)', marginRight: '8px' }}>{d.code}</span>
                  {d.titleFr}
                </strong>
                <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: d.severity === 'CRITICAL_IMMOBILIZATION' ? 'var(--df-status-critical-bg)' : 'var(--df-status-warning-bg)', color: d.severity === 'CRITICAL_IMMOBILIZATION' ? 'var(--df-status-critical)' : 'var(--df-status-warning)' }}>
                  {d.severity}
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--df-text-secondary)', margin: '6px 0' }}>{d.recommendedAction}</p>
              <div style={{ fontSize: '11.5px', color: 'var(--df-text-muted)' }}>
                {d.matchedParts.length > 0 ? (
                  <span>Pi?ces en stock : {d.matchedParts.map((p) => `${p.designation} (${p.quantityInStock} u ? ${p.unitCostDzd.toLocaleString('fr-FR')} DZD)`).join(' | ')}</span>
                ) : (
                  <span>Aucune pi?ce correspondante enregistr?e dans le stock magasin.</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
