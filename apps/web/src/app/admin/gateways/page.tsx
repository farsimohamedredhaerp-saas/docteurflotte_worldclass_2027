'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthClient } from '../../../lib/api-auth';
import { PlatformAdminClient } from '../../../lib/api-platform-admin';
import {
  GatewayIngestionMode,
  PlatformTelematicsGateway,
  TelematicsIngestionDiagnostics,
} from '@docteurflotte/contracts';
import {
  IconRadio,
  IconRefreshCw,
  IconCheck,
  IconShieldCheck,
  IconCpu,
  IconZap,
  IconAlertTriangle,
} from '../../../components/navigation/TechIcons';
import { AdminHardwareGovernanceSection } from './components/AdminHardwareGovernanceSection';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const VEHICLE_PROFILES: Array<{
  id: string;
  label: string;
  protocols: string;
  signals: string;
}> = [
  {
    id: 'HEAVY_TRUCK_J1939',
    label: 'Poids Lourds & Tracteurs Routiers (SAE J1939 / FMS)',
    protocols: 'PGN 61444/61445/65262/65263/65266/65270/65110/65198/64892',
    signals: 'RPM, Couple, Turbo/MAP, Pression Huile, Eau, AdBlue, Freins Air, FAP, Retarder, Charge Essieu',
  },
  {
    id: 'LCV_OBD2',
    label: 'Véhicules Légers & Utilitaires (OBD-II / CAN LCV)',
    protocols: 'Teltonika FMB003/FMC003, Flespi obd.*, ISO 15765-4',
    signals: 'RPM, Vitesse CAN, Charge Moteur, Papillon, MAF, Rail Carburant, STFT/LTFT, MIL, DTC, VIN',
  },
  {
    id: 'BTP_HYDRAULICS',
    label: 'Engins BTP, Mines & Carrières',
    protocols: 'J1939 / AVL IO 102/123/135',
    signals: 'Heures Moteur, Temp. Huile Hydraulique & Transmission, Pression Hydraulique, Prise de Force PTO',
  },
  {
    id: 'REEFER_COLD_CHAIN',
    label: 'Chaîne du Froid & Frigorifiques (Reefer / BLE)',
    protocols: 'Flespi ble.sensor.* / refrigerator.*, Teltonika EYE / io25-io28',
    signals: 'Sondes Temp. Compartiments 1-4, Consigne, Porte Ouverte, Humidité, État Compresseur',
  },
  {
    id: 'TANKER_ADR',
    label: 'Citernes Carburant & TMD / ADR',
    protocols: 'LLS Capacitif (lls.* / io201-203), CUSUM, Accéléromètre',
    signals: 'Sondes Niveau Litres Haute Précision, Vanne/Trou d’Homme, Alarme Choc/Tamper, Siphonnage',
  },
  {
    id: 'AGRI_TRACTOR',
    label: 'Tracteurs Agricoles & Groupes Électrogènes',
    protocols: 'J1939 / ISO 11783 / Teltonika DIN/AIN',
    signals: 'Heures Travail, Régime Prise de Force (PTO), Consommation L/h, Niveau Carburant, Tension Alternateur',
  },
];

interface GatewayDraftState {
  endpoint_url: string;
  api_port: number;
  protocol_ports: string;
  is_active_gateway: boolean;
  ingestion_enabled: boolean;
  can_decoding_enabled: boolean;
  ingestion_mode: GatewayIngestionMode;
  supported_vehicle_profiles: string[];
  webhook_token_input: string;
  rest_sync_enabled: boolean;
  rest_api_username: string;
  rest_api_token_input: string;
  flespi_default_device_type_id: string;
  flespi_channel_id: string;
  flespi_stream_id: string;
  notes: string;
}

export default function AdminGatewaysPage() {
  const [gateways, setGateways] = useState<PlatformTelematicsGateway[]>([]);
  const [diagnostics, setDiagnostics] = useState<TelematicsIngestionDiagnostics | null>(null);
  const [drafts, setDrafts] = useState<Record<string, GatewayDraftState>>({});
  const [oneTimeTokens, setOneTimeTokens] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const buildDraft = (gw: PlatformTelematicsGateway): GatewayDraftState => ({
    endpoint_url: gw.endpoint_url,
    api_port: gw.api_port,
    protocol_ports: gw.protocol_ports,
    is_active_gateway: gw.is_active_gateway,
    ingestion_enabled: gw.ingestion_enabled ?? true,
    can_decoding_enabled: gw.can_decoding_enabled ?? true,
    ingestion_mode: gw.ingestion_mode || 'GPS_AND_CAN',
    supported_vehicle_profiles:
      gw.supported_vehicle_profiles && gw.supported_vehicle_profiles.length > 0
        ? gw.supported_vehicle_profiles
        : VEHICLE_PROFILES.map((p) => p.id),
    webhook_token_input: '',
    rest_sync_enabled: gw.rest_sync_enabled ?? false,
    rest_api_username: gw.rest_api_username || '',
    rest_api_token_input: '',
    flespi_default_device_type_id:
      gw.flespi_default_device_type_id != null ? String(gw.flespi_default_device_type_id) : '',
    flespi_channel_id: gw.flespi_channel_id != null ? String(gw.flespi_channel_id) : '',
    flespi_stream_id: gw.flespi_stream_id != null ? String(gw.flespi_stream_id) : '',
    notes: gw.notes || '',
  });

  const loadGateways = () => {
    const session = AuthClient.getSession();
    if (!session.token) return;

    setIsLoading(true);
    setError(null);
    Promise.all([
      PlatformAdminClient.getGateways(session.token),
      PlatformAdminClient.getGatewayDiagnostics(session.token).catch(() => null),
    ])
      .then(([gws, diag]) => {
        setGateways(gws);
        setDiagnostics(diag);
        const nextDrafts: Record<string, GatewayDraftState> = {};
        gws.forEach((gw) => {
          nextDrafts[gw.id] = buildDraft(gw);
        });
        setDrafts(nextDrafts);
      })
      .catch((err) => {
        setError(err.message);
      })
      .finally(() => {
        setIsLoading(false);
      });
  };

  useEffect(() => {
    loadGateways();
  }, []);

  const copyToClipboard = (text: string, key: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => null);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2500);
    }
  };

  const handleSaveGateway = async (
    gw: PlatformTelematicsGateway,
    options?: { generateToken?: boolean; clearToken?: boolean; clearRestToken?: boolean },
  ) => {
    const session = AuthClient.getSession();
    const draft = drafts[gw.id];
    if (!session.token || !draft) return;

    setSavingId(gw.id);
    setFeedback(null);
    try {
      const updated = await PlatformAdminClient.updateGateway(
        gw.id,
        {
          endpoint_url: draft.endpoint_url,
          api_port: Number(draft.api_port),
          protocol_ports: draft.protocol_ports,
          is_active_gateway: draft.is_active_gateway,
          ingestion_enabled: draft.ingestion_enabled,
          can_decoding_enabled: draft.can_decoding_enabled,
          ingestion_mode: draft.ingestion_mode,
          supported_vehicle_profiles: draft.supported_vehicle_profiles,
          rest_sync_enabled: draft.rest_sync_enabled,
          rest_api_username: draft.rest_api_username.trim() || null,
          flespi_default_device_type_id: draft.flespi_default_device_type_id.trim()
            ? Number(draft.flespi_default_device_type_id)
            : null,
          flespi_channel_id: draft.flespi_channel_id.trim()
            ? Number(draft.flespi_channel_id)
            : null,
          flespi_stream_id: draft.flespi_stream_id.trim()
            ? Number(draft.flespi_stream_id)
            : null,
          notes: draft.notes,
          ...(options?.generateToken
            ? { generate_webhook_token: true }
            : options?.clearToken
              ? { clear_webhook_token: true }
              : draft.webhook_token_input.trim().length > 0
                ? { webhook_token: draft.webhook_token_input.trim() }
                : {}),
          ...(options?.clearRestToken
            ? { clear_rest_api_token: true }
            : draft.rest_api_token_input.trim().length > 0
              ? { rest_api_token: draft.rest_api_token_input.trim() }
              : {}),
        },
        session.token,
      );

      setGateways((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setDrafts((prev) => ({
        ...prev,
        [updated.id]: {
          ...buildDraft(updated),
          webhook_token_input: '',
          rest_api_token_input: '',
        },
      }));

      if (updated.generated_webhook_token) {
        setOneTimeTokens((prev) => ({
          ...prev,
          [updated.id]: updated.generated_webhook_token!,
        }));
      } else if (options?.clearToken) {
        setOneTimeTokens((prev) => {
          const copy = { ...prev };
          delete copy[updated.id];
          return copy;
        });
      }

      setFeedback({
        type: 'success',
        message: `Configuration de « ${updated.name} » enregistrée et cache d'ingestion invalidé.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur lors de la mise à jour de la passerelle.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const toggleProfile = (gwId: string, profileId: string) => {
    setDrafts((prev) => {
      const cur = prev[gwId];
      if (!cur) return prev;
      const exists = cur.supported_vehicle_profiles.includes(profileId);
      const nextProfiles = exists
        ? cur.supported_vehicle_profiles.filter((p) => p !== profileId)
        : [...cur.supported_vehicle_profiles, profileId];
      return {
        ...prev,
        [gwId]: { ...cur, supported_vehicle_profiles: nextProfiles },
      };
    });
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--df-text-main)', margin: '0 0 6px 0' }}>
            Passerelles Télématiques Souveraines (Traccar Self-Hosted &amp; Flespi)
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--df-text-secondary)', margin: 0 }}>
            Paramétrage centralisé de l&apos;ingestion GPS + Bus CAN Multi-Métiers, rotation sécurisée des tokens webhook et diagnostic temps réel.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <Link
            href="/telematics/hardware"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              backgroundColor: 'var(--df-status-info-bg)',
              border: '1px solid var(--df-status-info-border)',
              color: 'var(--df-status-info-text)',
              fontSize: '13px',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <IconRadio size={14} />
            <span>Catalogue Matériels Compatibles</span>
          </Link>

          <button
            onClick={loadGateways}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              backgroundColor: 'var(--df-bg-surface-2)',
              border: '1px solid var(--df-border-medium)',
              color: 'var(--df-text-main)',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <IconRefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            Actualiser
          </button>
        </div>
      </div>

      {/* Sovereign Notice Alert */}
      <div
        style={{
          padding: '14px 18px',
          borderRadius: '12px',
          backgroundColor: 'var(--df-status-info-bg)',
          border: '1px solid var(--df-status-info-border)',
          marginBottom: '20px',
          fontSize: '13px',
          color: 'var(--df-status-info-text)',
          lineHeight: 1.55,
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
        }}
      >
        <IconShieldCheck size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Architecture Hybride Souveraine (Loi 18-07 ANPDP) :</strong> Vous pouvez utiliser{' '}
          <strong>Traccar Self-Hosted</strong> (hébergé localement sur serveur algérien / on-premise),{' '}
          <strong>Flespi HTTP Stream</strong>, ou les <strong>deux simultanément</strong>. Les jetons configurés ici sont stockés uniquement sous forme de{' '}
          <code style={{ fontFamily: 'monospace', backgroundColor: 'var(--df-bg-surface-1)', color: 'var(--df-text-main)', padding: '1px 5px', borderRadius: '4px' }}>SHA-256</code> côté serveur (jamais renvoyés en clair), avec maintien automatique du fallback{' '}
          <code style={{ fontFamily: 'monospace', backgroundColor: 'var(--df-bg-surface-1)', color: 'var(--df-text-main)', padding: '1px 5px', borderRadius: '4px' }}>.env</code> pour les environnements air-gapped.
        </div>
      </div>

      {/* Diagnostics 24h */}
      {diagnostics && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px',
            marginBottom: '22px',
          }}
        >
          <div style={{ padding: '14px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-1)', border: '1px solid var(--df-border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>Trames Reçues (24h)</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--df-text-main)', fontFamily: 'monospace' }}>{diagnostics.totalEvents24h}</div>
          </div>
          <div style={{ padding: '14px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-1)', border: '1px solid var(--df-border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>Traccar Self-Hosted (24h)</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--df-telemetry-cyan)', fontFamily: 'monospace' }}>{diagnostics.traccarEvents24h}</div>
          </div>
          <div style={{ padding: '14px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-1)', border: '1px solid var(--df-border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>Flespi Stream (24h)</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--df-brand-primary)', fontFamily: 'monospace' }}>{diagnostics.flespiEvents24h}</div>
          </div>
          <div style={{ padding: '14px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-1)', border: '1px solid var(--df-border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>Trames CAN / IoT Enrichies</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--df-status-ok)', fontFamily: 'monospace' }}>{diagnostics.canEnrichedEvents24h}</div>
          </div>
          <div style={{ padding: '14px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-1)', border: '1px solid var(--df-border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>Boîtiers / Appairages Actifs</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--df-text-main)', fontFamily: 'monospace' }}>
              {diagnostics.activeDevicesCount} / {diagnostics.boundAssetsCount}
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            marginBottom: '18px',
            fontSize: '13px',
            fontWeight: 600,
            backgroundColor: feedback.type === 'success' ? 'var(--df-status-ok-bg)' : 'var(--df-status-danger-bg)',
            border: `1px solid ${feedback.type === 'success' ? 'var(--df-status-ok-border)' : 'var(--df-status-danger-border)'}`,
            color: feedback.type === 'success' ? 'var(--df-status-ok-text)' : 'var(--df-status-danger-text)',
          }}
        >
          {feedback.message}
        </div>
      )}

      {error && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: '10px',
            marginBottom: '18px',
            backgroundColor: 'var(--df-status-danger-bg)',
            border: '1px solid var(--df-status-danger-border)',
            color: 'var(--df-status-danger-text)',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <IconAlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Gateways Configuration Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '20px', marginBottom: '28px' }}>
        {gateways.map((gw) => {
          const draft = drafts[gw.id] || buildDraft(gw);
          const isFlespi = gw.provider_type === 'FLESPI_FAILOVER';
          const webhookFullUrl = `${API_BASE_URL}${gw.webhook_path || (isFlespi ? '/api/v1/ingest/webhooks/flespi' : '/api/v1/ingest/webhooks/traccar')}`;
          const oneTimeSecret = oneTimeTokens[gw.id];

          return (
            <div
              key={gw.id}
              style={{
                padding: '24px',
                borderRadius: '14px',
                backgroundColor: 'var(--df-bg-surface-1)',
                border: `1px solid ${draft.ingestion_enabled ? 'var(--df-status-info-border)' : 'var(--df-border-subtle)'}`,
                boxShadow: 'var(--df-shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--df-text-main)' }}>{gw.name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--df-text-muted)', fontFamily: 'monospace' }}>
                    {gw.provider_type} • {gw.max_packets_per_sec} msg/s
                  </div>
                </div>

                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '20px',
                    fontSize: '11px',
                    fontWeight: 700,
                    backgroundColor: draft.ingestion_enabled ? 'var(--df-status-ok-bg)' : 'var(--df-status-danger-bg)',
                    color: draft.ingestion_enabled ? 'var(--df-status-ok-text)' : 'var(--df-status-danger-text)',
                    border: `1px solid ${draft.ingestion_enabled ? 'var(--df-status-ok-border)' : 'var(--df-status-danger-border)'}`,
                  }}
                >
                  ● {draft.ingestion_enabled ? 'INGESTION ACTIVE' : 'INGESTION COUPÉE'}
                </span>
              </div>

              {/* Toggles */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', padding: '12px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-subtle)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={draft.ingestion_enabled}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [gw.id]: { ...draft, ingestion_enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>Activer l&apos;ingestion Webhook</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={draft.can_decoding_enabled}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [gw.id]: {
                          ...draft,
                          can_decoding_enabled: e.target.checked,
                          ingestion_mode: e.target.checked ? 'GPS_AND_CAN' : 'GPS_ONLY',
                        },
                      }))
                    }
                  />
                  <span>Décoder Bus CAN / J1939 / OBD-II / IoT</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-secondary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={draft.is_active_gateway}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [gw.id]: { ...draft, is_active_gateway: e.target.checked },
                      }))
                    }
                  />
                  <span>Passerelle Prioritaire par Défaut</span>
                </label>
              </div>

              {/* Endpoint & Mode */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                    {isFlespi ? 'Endpoint Passerelle Flespi' : 'URL Serveur Traccar Self-Hosted'}
                  </label>
                  <input
                    type="text"
                    value={draft.endpoint_url}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [gw.id]: { ...draft, endpoint_url: e.target.value } }))
                    }
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--df-border-subtle)',
                      backgroundColor: 'var(--df-bg-surface-2)',
                      color: 'var(--df-text-main)',
                      fontFamily: 'monospace',
                      fontSize: '12px',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                    Port API
                  </label>
                  <input
                    type="number"
                    value={draft.api_port}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [gw.id]: { ...draft, api_port: Number(e.target.value) } }))
                    }
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--df-border-subtle)',
                      backgroundColor: 'var(--df-bg-surface-2)',
                      color: 'var(--df-text-main)',
                      fontFamily: 'monospace',
                      fontSize: '12px',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                    Ports Protocolaires / Transport
                  </label>
                  <input
                    type="text"
                    value={draft.protocol_ports}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [gw.id]: { ...draft, protocol_ports: e.target.value } }))
                    }
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--df-border-subtle)',
                      backgroundColor: 'var(--df-bg-surface-2)',
                      color: 'var(--df-text-main)',
                      fontSize: '12px',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                    Mode d&apos;Interprétation
                  </label>
                  <select
                    value={draft.ingestion_mode}
                    onChange={(e) => {
                      const mode = e.target.value as GatewayIngestionMode;
                      setDrafts((prev) => ({
                        ...prev,
                        [gw.id]: {
                          ...draft,
                          ingestion_mode: mode,
                          can_decoding_enabled: mode !== 'GPS_ONLY',
                        },
                      }));
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--df-border-subtle)',
                      backgroundColor: 'var(--df-bg-surface-2)',
                      color: 'var(--df-text-main)',
                      fontSize: '12px',
                    }}
                  >
                    <option value="GPS_AND_CAN">GPS + CAN Complet</option>
                    <option value="GPS_ONLY">GPS Uniquement</option>
                    <option value="CAN_PASSIVE">CAN Haute Densité</option>
                  </select>
                </div>
              </div>

              {/* Webhook URL to paste in Flespi / Traccar */}
              <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-medium)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-telemetry-cyan)', textTransform: 'uppercase' }}>
                    {isFlespi ? 'URL Stream HTTP à copier dans Flespi' : 'URL Webhook forward.url (traccar.xml)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(webhookFullUrl, `url-${gw.id}`)}
                    style={{
                      padding: '3px 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      borderRadius: '6px',
                      border: '1px solid var(--df-status-info-border)',
                      backgroundColor: 'var(--df-status-info-bg)',
                      color: 'var(--df-status-info-text)',
                      cursor: 'pointer',
                    }}
                  >
                    {copiedKey === `url-${gw.id}` ? 'Copié ✓' : 'Copier URL'}
                  </button>
                </div>
                <code style={{ fontSize: '12px', fontWeight: 600, color: 'var(--df-text-main)', wordBreak: 'break-all' }}>
                  {webhookFullUrl}
                </code>
                <div style={{ fontSize: '11px', color: 'var(--df-text-secondary)', marginTop: '4px' }}>
                  {isFlespi
                    ? 'Header requis : x-flespi-token: <token> ou Authorization: FlespiToken <token>'
                    : 'Header requis : x-traccar-signature: <token> ou Authorization: Bearer <token>'}
                </div>
              </div>

              {/* Token Configuration */}
              <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--df-text-main)' }}>
                    Jeton de Sécurité Webhook ({isFlespi ? 'FLESPI_WEBHOOK_TOKEN' : 'TRACCAR_WEBHOOK_SECRET'})
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      fontFamily: 'monospace',
                      color: gw.webhook_token_configured ? 'var(--df-status-ok-text)' : 'var(--df-status-warning-text)',
                    }}
                  >
                    {gw.webhook_token_configured
                      ? `Actif (${gw.webhook_token_source} • ${gw.webhook_token_hint || '****'})`
                      : 'Non défini (ouvert en dev uniquement)'}
                  </span>
                </div>

                {oneTimeSecret && (
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--df-status-ok-bg)',
                      border: '1px solid var(--df-status-ok-border)',
                      marginBottom: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-status-ok-text)' }}>
                        Nouveau jeton généré (affiché une seule fois) :
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(oneTimeSecret, `tok-${gw.id}`)}
                        style={{
                          padding: '2px 8px',
                          fontSize: '11px',
                          fontWeight: 600,
                          borderRadius: '6px',
                          border: '1px solid var(--df-status-ok-border)',
                          backgroundColor: 'var(--df-bg-surface-1)',
                          color: 'var(--df-status-ok-text)',
                          cursor: 'pointer',
                        }}
                      >
                        {copiedKey === `tok-${gw.id}` ? 'Copié ✓' : 'Copier le Jeton'}
                      </button>
                    </div>
                    <code style={{ fontSize: '12px', fontWeight: 700, color: 'var(--df-text-main)', wordBreak: 'break-all' }}>{oneTimeSecret}</code>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Saisir un nouveau secret (>= 12 caractères)..."
                    value={draft.webhook_token_input}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [gw.id]: { ...draft, webhook_token_input: e.target.value },
                      }))
                    }
                    style={{
                      flex: 1,
                      minWidth: '180px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--df-border-medium)',
                      backgroundColor: 'var(--df-bg-surface-1)',
                      color: 'var(--df-text-main)',
                      fontFamily: 'monospace',
                      fontSize: '12px',
                    }}
                  />
                  <button
                    type="button"
                    disabled={savingId === gw.id}
                    onClick={() => handleSaveGateway(gw, { generateToken: true })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--df-status-info-border)',
                      backgroundColor: 'var(--df-status-info-bg)',
                      color: 'var(--df-status-info-text)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <IconZap size={13} />
                    Générer Token
                  </button>
                  {gw.webhook_token_source === 'DATABASE' && (
                    <button
                      type="button"
                      disabled={savingId === gw.id}
                      onClick={() => handleSaveGateway(gw, { clearToken: true })}
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--df-status-danger-border)',
                        backgroundColor: 'var(--df-status-danger-bg)',
                        color: 'var(--df-status-danger-text)',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Révoquer DB
                    </button>
                  )}
                </div>
              </div>

              {/* Outbound REST API Device Synchronization (Push / Pull) */}
              <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-subtle)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700, color: 'var(--df-text-main)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.rest_sync_enabled}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [gw.id]: { ...draft, rest_sync_enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>Synchronisation API des Boîtiers (Push / Pull IMEI)</span>
                  </label>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      fontFamily: 'monospace',
                      color: gw.rest_api_token_configured ? 'var(--df-status-ok-text)' : 'var(--df-status-warning-text)',
                    }}
                  >
                    {gw.rest_api_token_configured
                      ? `Token REST (${gw.rest_api_token_source} • ${gw.rest_api_token_hint || '****'})`
                      : 'Token REST non défini'}
                  </span>
                </div>

                {!isFlespi && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="User Traccar (si Basic Auth)"
                      value={draft.rest_api_username}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [gw.id]: { ...draft, rest_api_username: e.target.value },
                        }))
                      }
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--df-border-medium)',
                        backgroundColor: 'var(--df-bg-surface-1)',
                        color: 'var(--df-text-main)',
                        fontSize: '12px',
                      }}
                    />
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Token API ou mot de passe Traccar (chiffré AES-256)"
                      value={draft.rest_api_token_input}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [gw.id]: { ...draft, rest_api_token_input: e.target.value },
                        }))
                      }
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--df-border-medium)',
                        backgroundColor: 'var(--df-bg-surface-1)',
                        color: 'var(--df-text-main)',
                        fontFamily: 'monospace',
                        fontSize: '12px',
                      }}
                    />
                  </div>
                )}

                {isFlespi && (
                  <>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="password"
                        autoComplete="new-password"
                        placeholder="Flespi REST Token (acl gw/devices — chiffré AES-256)"
                        value={draft.rest_api_token_input}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [gw.id]: { ...draft, rest_api_token_input: e.target.value },
                          }))
                        }
                        style={{
                          flex: 1,
                          minWidth: '200px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid var(--df-border-medium)',
                          backgroundColor: 'var(--df-bg-surface-1)',
                          color: 'var(--df-text-main)',
                          fontFamily: 'monospace',
                          fontSize: '12px',
                        }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                      <input
                        type="number"
                        placeholder="device_type_id (auto)"
                        title="ID type de boîtier Flespi par défaut (optionnel, auto-détecté sinon)"
                        value={draft.flespi_default_device_type_id}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [gw.id]: { ...draft, flespi_default_device_type_id: e.target.value },
                          }))
                        }
                        style={{
                          padding: '7px 9px',
                          borderRadius: '8px',
                          border: '1px solid var(--df-border-medium)',
                          backgroundColor: 'var(--df-bg-surface-1)',
                          color: 'var(--df-text-main)',
                          fontFamily: 'monospace',
                          fontSize: '11px',
                        }}
                      />
                      <input
                        type="number"
                        placeholder="channel_id (opt.)"
                        title="ID Channel Flespi (optionnel)"
                        value={draft.flespi_channel_id}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [gw.id]: { ...draft, flespi_channel_id: e.target.value },
                          }))
                        }
                        style={{
                          padding: '7px 9px',
                          borderRadius: '8px',
                          border: '1px solid var(--df-border-medium)',
                          backgroundColor: 'var(--df-bg-surface-1)',
                          color: 'var(--df-text-main)',
                          fontFamily: 'monospace',
                          fontSize: '11px',
                        }}
                      />
                      <input
                        type="number"
                        placeholder="stream_id (auto-attach)"
                        title="ID Stream HTTP Flespi pour rattacher automatiquement les nouveaux boîtiers"
                        value={draft.flespi_stream_id}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [gw.id]: { ...draft, flespi_stream_id: e.target.value },
                          }))
                        }
                        style={{
                          padding: '7px 9px',
                          borderRadius: '8px',
                          border: '1px solid var(--df-border-medium)',
                          backgroundColor: 'var(--df-bg-surface-1)',
                          color: 'var(--df-text-main)',
                          fontFamily: 'monospace',
                          fontSize: '11px',
                        }}
                      />
                    </div>
                  </>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', color: 'var(--df-text-secondary)' }}>
                    {gw.last_sync_at
                      ? `Dernière synchro API (${gw.last_sync_status || 'OK'}) : ${new Date(gw.last_sync_at).toLocaleString('fr-FR')} — ${gw.last_sync_summary || ''}`
                      : 'Synchronise les boîtiers (IMEI) depuis/vers /telematics et la création de véhicule.'}
                  </span>
                  {gw.rest_api_token_source === 'DATABASE' && (
                    <button
                      type="button"
                      disabled={savingId === gw.id}
                      onClick={() => handleSaveGateway(gw, { clearRestToken: true })}
                      style={{
                        padding: '4px 9px',
                        borderRadius: '6px',
                        border: '1px solid var(--df-status-danger-border)',
                        backgroundColor: 'var(--df-status-danger-bg)',
                        color: 'var(--df-status-danger-text)',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Révoquer Token REST
                    </button>
                  )}
                </div>
              </div>

              {/* Vehicle CAN Profiles */}
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Profils CAN &amp; Métiers Interprétés
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  {VEHICLE_PROFILES.map((profile) => {
                    const checked = draft.supported_vehicle_profiles.includes(profile.id);
                    return (
                      <label
                        key={profile.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: checked ? 600 : 500,
                          backgroundColor: checked ? 'var(--df-status-ok-bg)' : 'var(--df-bg-surface-2)',
                          border: `1px solid ${checked ? 'var(--df-status-ok-border)' : 'var(--df-border-subtle)'}`,
                          color: checked ? 'var(--df-status-ok-text)' : 'var(--df-text-secondary)',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProfile(gw.id, profile.id)}
                        />
                        <span>{profile.label.split(' (')[0]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Actions Footer */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid var(--df-border-subtle)' }}>
                <span style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>
                  Dernière synchro : {new Date(gw.last_heartbeat_at).toLocaleString('fr-FR')}
                </span>

                <button
                  type="button"
                  disabled={savingId === gw.id}
                  onClick={() => handleSaveGateway(gw)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'var(--df-brand-primary)',
                    color: 'var(--df-text-on-brand)',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    opacity: savingId === gw.id ? 0.6 : 1,
                  }}
                >
                  <IconCheck size={14} />
                  {savingId === gw.id ? 'Enregistrement...' : 'Enregistrer la Passerelle'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Multi-Vehicle CAN Matrix Reference */}
      <div
        style={{
          padding: '22px',
          borderRadius: '14px',
          backgroundColor: 'var(--df-bg-surface-1)',
          border: '1px solid var(--df-border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
          <IconCpu size={18} style={{ color: 'var(--df-telemetry-cyan)' }} />
          <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--df-text-main)', margin: 0 }}>
            Matrice d&apos;Interprétation CAN / OBD-II / IoT Multi-Métiers (Traccar &amp; Flespi)
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '12px' }}>
          {VEHICLE_PROFILES.map((p) => (
            <div
              key={p.id}
              style={{
                padding: '14px',
                borderRadius: '10px',
                backgroundColor: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-subtle)',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '4px' }}>
                {p.label}
              </div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--df-telemetry-cyan)', fontFamily: 'monospace', marginBottom: '6px' }}>
                {p.protocols}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--df-text-secondary)', lineHeight: 1.45 }}>
                {p.signals}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Gouvernance Réglementaire DZ : Attribution Boîtiers -> Tenants & Approbations Appairage */}
      <AdminHardwareGovernanceSection />
    </div>
  );
}
