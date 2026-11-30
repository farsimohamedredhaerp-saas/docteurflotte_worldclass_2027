'use client';

import React, { useState, useMemo } from 'react';
import { DBC_CAN_DEFINITIONS, decodeRawCanFrame } from '@/lib/api-maintenance-40';

type InspectorProtocol = 'J1939' | 'OBD2' | 'UNIVERSAL_JSON';

interface Obd2Preset {
  id: string;
  label: string;
  sampleHex: string;
  description: string;
}

const OBD2_PRESETS: Obd2Preset[] = [
  { id: '0x0C', label: 'Mode 01 · PID 0x0C — Régime Moteur (RPM)', sampleHex: '04 41 0C 1A F8', description: 'Standard ISO 15765-4 / SAE J1979 (Utilitaires & VL)' },
  { id: '0x05', label: 'Mode 01 · PID 0x05 — Température Liquide Refroidissement', sampleHex: '03 41 05 82', description: 'Formule : A - 40 (°C)' },
  { id: '0x2F', label: 'Mode 01 · PID 0x2F — Niveau Carburant (%)', sampleHex: '03 41 2F A6', description: 'Formule : A × 100 / 255 (%)' },
  { id: '0x04', label: 'Mode 01 · PID 0x04 — Charge Moteur Calculée (%)', sampleHex: '03 41 04 7F', description: 'Formule : A × 100 / 255 (%)' },
  { id: '0x42', label: 'Mode 01 · PID 0x42 — Tension Calculateur / Batterie (V)', sampleHex: '04 41 42 36 B0', description: 'Formule : ((A × 256) + B) / 1000 (V)' },
  { id: '0x43', label: 'Mode 03 · 0x43 — Décodage Codes Défaut DTC (P/C/B/U)', sampleHex: '43 00 87 01 33 C1 23', description: 'Décode les paires hexadécimales en codes défaut OBD-II' },
];

const UNIVERSAL_JSON_SAMPLE = JSON.stringify(
  {
    rpm: 2150,
    coolantTemp: 89,
    fuelLevel: 64.5,
    odometer: 600400000,
    power: 14.1,
    dtcs: 'P0087',
  },
  null,
  2
);

function decodeObd2Client(hexPayload: string): Array<{ signal: string; code: string; raw: string; value: string; unit: string }> {
  const cleanHex = hexPayload.replace(/[^0-9a-fA-F]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i + 1 < cleanHex.length; i += 2) {
    bytes.push(parseInt(cleanHex.slice(i, i + 2), 16));
  }
  if (bytes.length < 2) return [];
  const startIdx = bytes[0] <= 0x07 && (bytes[1] === 0x41 || bytes[1] === 0x43) ? 1 : 0;
  const service = bytes[startIdx];

  if (service === 0x41 && bytes.length >= startIdx + 3) {
    const pid = bytes[startIdx + 1];
    const A = bytes[startIdx + 2] ?? 0;
    const B = bytes[startIdx + 3] ?? 0;
    const pidHex = `PID 0x${pid.toString(16).toUpperCase().padStart(2, '0')}`;

    switch (pid) {
      case 0x04:
        return [{ signal: 'Charge Moteur Calculée', code: pidHex, raw: String(A), value: ((A * 100) / 255).toFixed(1), unit: '%' }];
      case 0x05:
        return [{ signal: 'Température Eau Moteur (OBD-II)', code: pidHex, raw: String(A), value: String(A - 40), unit: '°C' }];
      case 0x0c:
        return [{ signal: 'Régime Moteur (OBD-II)', code: pidHex, raw: String((A * 256) + B), value: (((A * 256) + B) / 4).toFixed(1), unit: 'rpm' }];
      case 0x0d:
        return [{ signal: 'Vitesse Véhicule (OBD-II)', code: pidHex, raw: String(A), value: String(A), unit: 'km/h' }];
      case 0x0f:
        return [{ signal: 'Température Air Admission', code: pidHex, raw: String(A), value: String(A - 40), unit: '°C' }];
      case 0x10:
        return [{ signal: 'Débit d’Air Massique (MAF)', code: pidHex, raw: String((A * 256) + B), value: (((A * 256) + B) / 100).toFixed(2), unit: 'g/s' }];
      case 0x11:
        return [{ signal: 'Position Papillon', code: pidHex, raw: String(A), value: ((A * 100) / 255).toFixed(1), unit: '%' }];
      case 0x2f:
        return [{ signal: 'Niveau Carburant Réservoir', code: pidHex, raw: String(A), value: ((A * 100) / 255).toFixed(1), unit: '%' }];
      case 0x42:
        return [{ signal: 'Tension Calculateur / Batterie', code: pidHex, raw: String((A * 256) + B), value: (((A * 256) + B) / 1000).toFixed(2), unit: 'V' }];
      case 0x5c:
        return [{ signal: 'Température Huile Moteur', code: pidHex, raw: String(A), value: String(A - 40), unit: '°C' }];
      default:
        return [{ signal: 'PID OBD-II générique', code: pidHex, raw: `${A} / ${B}`, value: `${A}`, unit: 'raw' }];
    }
  }

  if (service === 0x43) {
    const prefixes = ['P', 'C', 'B', 'U'];
    const rows: Array<{ signal: string; code: string; raw: string; value: string; unit: string }> = [];
    for (let i = startIdx + 1; i + 1 < bytes.length; i += 2) {
      const b1 = bytes[i];
      const b2 = bytes[i + 1];
      if (b1 === 0 && b2 === 0) continue;
      const dtc = `${prefixes[(b1 >> 6) & 0x03]}${(b1 >> 4) & 0x03}${(b1 & 0x0f).toString(16).toUpperCase()}${((b2 >> 4) & 0x0f).toString(16).toUpperCase()}${(b2 & 0x0f).toString(16).toUpperCase()}`;
      rows.push({
        signal: 'Code Défaut OBD-II (Mode 03)',
        code: 'Mode 03',
        raw: `${b1.toString(16).toUpperCase().padStart(2, '0')} ${b2.toString(16).toUpperCase().padStart(2, '0')}`,
        value: dtc,
        unit: 'DTC',
      });
    }
    return rows;
  }

  return [];
}

const UNIVERSAL_FIELD_MAP: Record<string, { label: string; canonical: string; unit: string }> = {
  rpm: { label: 'Régime Moteur', canonical: 'engineRpm', unit: 'rpm' },
  'can.engine.rpm': { label: 'Régime Moteur (CAN)', canonical: 'engineRpm', unit: 'rpm' },
  'obd.rpm': { label: 'Régime Moteur (OBD)', canonical: 'obdEngineRpm', unit: 'rpm' },
  coolantTemp: { label: 'Température Eau', canonical: 'coolantTempC', unit: '°C' },
  'can.engine.coolant.temperature': { label: 'Température Eau (CAN)', canonical: 'coolantTempC', unit: '°C' },
  'obd.coolant.temperature': { label: 'Température Eau (OBD)', canonical: 'obdCoolantTempC', unit: '°C' },
  fuelLevel: { label: 'Niveau Carburant', canonical: 'fuelLevelPct', unit: '%' },
  'can.fuel.level': { label: 'Niveau Carburant (CAN)', canonical: 'fuelLevelPct', unit: '%' },
  'obd.fuel.level': { label: 'Niveau Carburant (OBD)', canonical: 'obdFuelLevelPct', unit: '%' },
  odometer: { label: 'Odomètre Total', canonical: 'odometerMeters', unit: 'm' },
  totalDistance: { label: 'Distance Totale', canonical: 'odometerMeters', unit: 'm' },
  power: { label: 'Tension Batterie', canonical: 'batteryV', unit: 'V' },
  oilPressure: { label: 'Pression Huile', canonical: 'oilPressureKpa', unit: 'kPa' },
  dtcs: { label: 'Codes Défaut DTC', canonical: 'activeDtcs', unit: 'DTC' },
};

export function DbcFrameInspector() {
  const [protocol, setProtocol] = useState<InspectorProtocol>('OBD2');
  const [selectedDbcFrameHex, setSelectedDbcFrameHex] = useState<string>(
    DBC_CAN_DEFINITIONS[0]?.frameIdHex || '0x18FEEE00'
  );
  const [j1939Payload, setJ1939Payload] = useState<string>('5C 40 82 00 00 00 00 00');
  const [selectedObdPreset, setSelectedObdPreset] = useState<string>(OBD2_PRESETS[0].id);
  const [obdPayload, setObdPayload] = useState<string>(OBD2_PRESETS[0].sampleHex);
  const [universalJson, setUniversalJson] = useState<string>(UNIVERSAL_JSON_SAMPLE);

  const decodedJ1939 = useMemo(
    () => decodeRawCanFrame(selectedDbcFrameHex, j1939Payload),
    [selectedDbcFrameHex, j1939Payload]
  );

  const decodedObd2 = useMemo(() => decodeObd2Client(obdPayload), [obdPayload]);

  const decodedUniversal = useMemo(() => {
    try {
      const parsed = JSON.parse(universalJson) as Record<string, unknown>;
      return Object.entries(parsed).map(([k, v]) => {
        const meta = UNIVERSAL_FIELD_MAP[k];
        return {
          signal: meta ? meta.label : k,
          code: meta ? meta.canonical : `raw.${k}`,
          raw: String(v),
          value: String(v),
          unit: meta ? meta.unit : '—',
        };
      });
    } catch {
      return null;
    }
  }, [universalJson]);

  const tabButtonStyle = (active: boolean): React.CSSProperties => ({
    padding: '6px 12px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: 700,
    cursor: 'pointer',
    border: active ? '1px solid var(--df-brand-primary)' : '1px solid var(--df-border-subtle)',
    background: active ? 'var(--df-brand-glow)' : 'var(--df-bg-surface-2)',
    color: active ? 'var(--df-brand-primary)' : 'var(--df-text-secondary)',
  });

  return (
    <div
      style={{
        background: 'var(--df-bg-surface-1)',
        border: '1px solid var(--df-border-subtle)',
        borderRadius: 'var(--df-radius-lg)',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--df-text-main)', margin: 0 }}>
            Inspecteur Multi-Protocole (OBD-II · SAE J1939 · Universel Multi-Marques)
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--df-text-secondary)', margin: '3px 0 0 0' }}>
            Décodage physique agnostique de marque : ISO 15765-4 OBD-II (utilitaires/VL), SAE J1939/OpenDBC (poids lourds/BTP) et payloads JSON Traccar / flespi / Ruptela / Queclink / Teltonika.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setProtocol('OBD2')} style={tabButtonStyle(protocol === 'OBD2')}>
            OBD-II (ISO 15765-4)
          </button>
          <button type="button" onClick={() => setProtocol('J1939')} style={tabButtonStyle(protocol === 'J1939')}>
            SAE J1939 / .DBC
          </button>
          <button type="button" onClick={() => setProtocol('UNIVERSAL_JSON')} style={tabButtonStyle(protocol === 'UNIVERSAL_JSON')}>
            JSON Universel (200+ marques)
          </button>
        </div>
      </div>

      {protocol === 'OBD2' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
              PID / Mode OBD-II (Utilitaires, VL, Kangoo, Hilux) :
            </label>
            <select
              value={selectedObdPreset}
              onChange={(e) => {
                setSelectedObdPreset(e.target.value);
                const found = OBD2_PRESETS.find((p) => p.id === e.target.value);
                if (found) setObdPayload(found.sampleHex);
              }}
              style={{
                width: '100%',
                background: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-medium)',
                borderRadius: '6px',
                color: 'var(--df-text-main)',
                fontSize: '12.5px',
                padding: '7px 10px',
                fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              {OBD2_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
              Trame Réponse Hexadécimale OBD-II (0x41 / 0x43) :
            </label>
            <input
              type="text"
              value={obdPayload}
              onChange={(e) => setObdPayload(e.target.value)}
              style={{
                width: '100%',
                background: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-medium)',
                borderRadius: '6px',
                color: 'var(--df-status-ok)',
                fontSize: '12.5px',
                padding: '7px 10px',
                fontFamily: "'JetBrains Mono', monospace",
              }}
            />
          </div>
        </div>
      )}

      {protocol === 'J1939' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
              Trame CAN J1939 (ID Hex / Nom) :
            </label>
            <select
              value={selectedDbcFrameHex}
              onChange={(e) => setSelectedDbcFrameHex(e.target.value)}
              style={{
                width: '100%',
                background: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-medium)',
                borderRadius: '6px',
                color: 'var(--df-text-main)',
                fontSize: '12.5px',
                padding: '7px 10px',
                fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              {DBC_CAN_DEFINITIONS.map((def) => (
                <option key={def.frameIdHex} value={def.frameIdHex}>
                  {def.frameIdHex} — {def.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
              Payload Brut Hexadécimal (8 octets) :
            </label>
            <input
              type="text"
              value={j1939Payload}
              onChange={(e) => setJ1939Payload(e.target.value)}
              style={{
                width: '100%',
                background: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-medium)',
                borderRadius: '6px',
                color: 'var(--df-status-ok)',
                fontSize: '12.5px',
                padding: '7px 10px',
                fontFamily: "'JetBrains Mono', monospace",
              }}
            />
          </div>
        </div>
      )}

      {protocol === 'UNIVERSAL_JSON' && (
        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
            Attributs JSON bruts d’un boîtier (Traccar, flespi, Ruptela, Queclink, CalAmp, OsmAnd, Teltonika) :
          </label>
          <textarea
            rows={5}
            value={universalJson}
            onChange={(e) => setUniversalJson(e.target.value)}
            style={{
              width: '100%',
              background: 'var(--df-bg-surface-2)',
              border: '1px solid var(--df-border-medium)',
              borderRadius: '6px',
              color: 'var(--df-text-main)',
              fontSize: '12px',
              padding: '8px 10px',
              fontFamily: "'JetBrains Mono', monospace",
            }}
          />
        </div>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--df-border-medium)', color: 'var(--df-text-muted)' }}>
              <th style={{ padding: '8px 12px' }}>Signal Décodé</th>
              <th style={{ padding: '8px 12px' }}>{protocol === 'J1939' ? 'SPN' : protocol === 'OBD2' ? 'PID / Mode' : 'Champ Canonique'}</th>
              <th style={{ padding: '8px 12px' }}>Valeur Brute</th>
              <th style={{ padding: '8px 12px' }}>Valeur Physique</th>
              <th style={{ padding: '8px 12px' }}>Unité</th>
            </tr>
          </thead>
          <tbody>
            {protocol === 'J1939' &&
              decodedJ1939?.signals.map((sig, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--df-text-main)' }}>{sig.name}</td>
                  <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-brand-primary)' }}>{sig.spn ?? '--'}</td>
                  <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-text-secondary)' }}>{sig.rawValue}</td>
                  <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--df-status-ok)' }}>{sig.physicalValue.toFixed(2)}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--df-text-secondary)' }}>{sig.unit}</td>
                </tr>
              ))}
            {protocol === 'OBD2' &&
              decodedObd2.map((row, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--df-text-main)' }}>{row.signal}</td>
                  <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-brand-primary)' }}>{row.code}</td>
                  <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-text-secondary)' }}>{row.raw}</td>
                  <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--df-status-ok)' }}>{row.value}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--df-text-secondary)' }}>{row.unit}</td>
                </tr>
              ))}
            {protocol === 'UNIVERSAL_JSON' &&
              (decodedUniversal ? (
                decodedUniversal.map((row, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--df-text-main)' }}>{row.signal}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-brand-primary)' }}>{row.code}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--df-text-secondary)' }}>{row.raw}</td>
                    <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--df-status-ok)' }}>{row.value}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--df-text-secondary)' }}>{row.unit}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ padding: '12px', color: 'var(--df-status-critical)' }}>
                    JSON invalide : vérifiez la syntaxe des accolades et guillemets.
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
