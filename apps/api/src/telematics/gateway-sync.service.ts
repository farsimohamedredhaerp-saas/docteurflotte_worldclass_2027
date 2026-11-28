import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import {
  DeviceStatus,
  GatewaySyncProviderReport,
  TelematicsDevice,
  TelematicsSyncReport,
} from '@docteurflotte/contracts';
import { DatabaseService } from '../database/database.service';
import { decryptGatewaySecret } from '../common/secret-crypto.util';
import { TraccarAdapterService } from './traccar-adapter.service';
import { TelemetryStorageService } from '../fleet-intelligence/services/telemetry-storage.service';
import { TelemetryNormalizerService } from '../fleet-intelligence/services/telemetry-normalizer.service';
import { CanonicalTelemetryEvent } from '../fleet-intelligence/dto/telemetry-ingestion.dto';

interface GatewayRestRow {
  id: string;
  provider_type: 'TRACCAR_SELF_HOSTED' | 'FLESPI_FAILOVER' | string;
  endpoint_url: string;
  api_port: number | string;
  is_active_gateway: boolean;
  rest_sync_enabled: boolean;
  rest_api_token_enc: string | null;
  rest_api_username: string | null;
  flespi_default_device_type_id: number | string | null;
  flespi_channel_id: number | string | null;
  flespi_stream_id: number | string | null;
}

interface ResolvedGatewaySyncConfig {
  id?: string;
  provider: 'TRACCAR_SELF_HOSTED' | 'FLESPI_FAILOVER';
  enabled: boolean;
  configured: boolean;
  baseUrl: string;
  token?: string;
  username?: string;
  flespiDeviceTypeId?: number;
  flespiChannelId?: number;
  flespiStreamId?: number;
}

@Injectable()
export class GatewaySyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GatewaySyncService.name);
  private flespiDeviceTypesCache: { expiresAt: number; items: Array<{ id: number; name: string }> } | null = null;
  private readonly lastSeenFlespiActiveByDeviceId = new Map<number, number>();
  private flespiPollTimer: NodeJS.Timeout | null = null;
  private isPollingFlespi = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly traccarAdapter: TraccarAdapterService,
    @Optional() private readonly telemetryStorage?: TelemetryStorageService,
    @Optional() private readonly normalizer?: TelemetryNormalizerService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.FLESPI_POLL_DISABLED === 'true') {
      return;
    }
    const intervalMs = Math.max(5000, Number(process.env.FLESPI_POLL_INTERVAL_MS || 10000));
    this.flespiPollTimer = setInterval(() => {
      void this.pollFlespiTelemetryIfEnabled();
    }, intervalMs);
    this.flespiPollTimer.unref();

    // Amorçage initial léger après démarrage du serveur
    const startupTimer = setTimeout(() => {
      void this.pollFlespiTelemetryIfEnabled();
    }, 3000);
    startupTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.flespiPollTimer) {
      clearInterval(this.flespiPollTimer);
      this.flespiPollTimer = null;
    }
  }

  private normalizeTraccarBaseUrl(endpointUrl?: string, apiPort?: number | string): string {
    const fallback = process.env.TRACCAR_URL?.trim() || 'http://localhost:8085';
    if (!endpointUrl || !endpointUrl.trim()) return fallback;

    const raw = endpointUrl.trim();
    const withScheme = /^https?:\/\//i.test(raw)
      ? raw
      : `http://${raw}${apiPort ? `:${Number(apiPort)}` : ''}`;
    try {
      const parsed = new URL(withScheme);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return fallback;
      if (parsed.hostname === '169.254.169.254' || parsed.hostname === 'metadata.google.internal') {
        return fallback;
      }
      // Si l'URL n'a pas de port explicite et un api_port non standard (ex: 8085), l'appliquer
      if (!parsed.port && apiPort && Number(apiPort) !== 80 && Number(apiPort) !== 443) {
        parsed.port = String(Number(apiPort));
      }
      return parsed.toString().replace(/\/+$/, '');
    } catch {
      return fallback;
    }
  }

  private normalizeFlespiBaseUrl(endpointUrl?: string): string {
    const defaultUrl = 'https://flespi.io';
    if (!endpointUrl || !endpointUrl.trim()) return defaultUrl;
    try {
      const raw = /^https?:\/\//i.test(endpointUrl.trim())
        ? endpointUrl.trim()
        : `https://${endpointUrl.trim()}`;
      const parsed = new URL(raw);
      // Protection SSRF : Flespi doit pointer uniquement vers *.flespi.io en HTTPS
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'flespi.io' || parsed.hostname.endsWith('.flespi.io'))
      ) {
        return `${parsed.protocol}//${parsed.host}`;
      }
      return defaultUrl;
    } catch {
      return defaultUrl;
    }
  }

  private async loadGatewaySyncConfigs(): Promise<ResolvedGatewaySyncConfig[]> {
    const pool = this.db.getPool();
    let rows: GatewayRestRow[] = [];
    if (pool) {
      const res = await pool.query<GatewayRestRow>(
        `SELECT id, provider_type, endpoint_url, api_port, is_active_gateway,
                rest_sync_enabled, rest_api_token_enc, rest_api_username,
                flespi_default_device_type_id, flespi_channel_id, flespi_stream_id
         FROM platform_telematics_gateways
         WHERE provider_type IN ('TRACCAR_SELF_HOSTED', 'FLESPI_FAILOVER')`,
      ).catch(() => ({ rows: [] as GatewayRestRow[] }));
      rows = res.rows;
    }

    const traccarRow = rows.find((r) => r.provider_type === 'TRACCAR_SELF_HOSTED');
    const flespiRow = rows.find((r) => r.provider_type === 'FLESPI_FAILOVER');

    const traccarDbToken = decryptGatewaySecret(traccarRow?.rest_api_token_enc);
    const traccarEnvToken = process.env.TRACCAR_API_TOKEN?.trim() || process.env.TRACCAR_PASSWORD?.trim();
    const traccarUsername = traccarRow?.rest_api_username?.trim() || process.env.TRACCAR_USERNAME?.trim();
    const traccarToken = traccarDbToken || traccarEnvToken || undefined;

    const flespiDbToken = decryptGatewaySecret(flespiRow?.rest_api_token_enc);
    const flespiEnvToken = process.env.FLESPI_REST_TOKEN?.trim();
    const flespiToken = (flespiDbToken || flespiEnvToken || '').replace(/^FlespiToken\s+/i, '').trim() || undefined;

    return [
      {
        id: traccarRow?.id,
        provider: 'TRACCAR_SELF_HOSTED',
        enabled: traccarRow ? Boolean(traccarRow.rest_sync_enabled) : Boolean(traccarEnvToken),
        configured: Boolean(traccarToken),
        baseUrl: this.normalizeTraccarBaseUrl(traccarRow?.endpoint_url, traccarRow?.api_port),
        token: traccarToken,
        username: traccarUsername,
      },
      {
        id: flespiRow?.id,
        provider: 'FLESPI_FAILOVER',
        enabled: flespiRow ? Boolean(flespiRow.rest_sync_enabled) : Boolean(flespiEnvToken),
        configured: Boolean(flespiToken),
        baseUrl: this.normalizeFlespiBaseUrl(flespiRow?.endpoint_url),
        token: flespiToken,
        flespiDeviceTypeId:
          flespiRow?.flespi_default_device_type_id != null
            ? Number(flespiRow.flespi_default_device_type_id)
            : undefined,
        flespiChannelId:
          flespiRow?.flespi_channel_id != null ? Number(flespiRow.flespi_channel_id) : undefined,
        flespiStreamId:
          flespiRow?.flespi_stream_id != null ? Number(flespiRow.flespi_stream_id) : undefined,
      },
    ];
  }

  /**
   * Vérifie qu'un IMEI n'est pas déjà attribué à un autre tenant (Fail-Closed multi-tenant).
   */
  async assertImeiAvailableForTenant(tenantId: string, uniqueId: string): Promise<void> {
    const clean = uniqueId.trim();
    const pool = this.db.getPool();
    if (!pool) return;

    const client = await pool.connect();
    let conflicting = false;
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);
      const res = await client.query<{ tenant_id: string }>(
        `SELECT tenant_id FROM telematics_devices WHERE unique_id = $1 AND tenant_id <> $2 LIMIT 1`,
        [clean, tenantId],
      );
      await client.query('COMMIT');
      conflicting = res.rows.length > 0;
    } catch (err) {
      await Promise.resolve(client.query('ROLLBACK')).catch(() => null);
      throw err;
    } finally {
      client.release();
    }

    if (conflicting) {
      throw new ConflictException(
        `L'IMEI ${clean} est déjà provisionné par une autre organisation.`,
      );
    }
  }

  private async getGlobalImeiOwnerMap(): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const pool = this.db.getPool();
    if (!pool) return map;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);
      const res = await client.query<{ unique_id: string; tenant_id: string }>(
        `SELECT unique_id, tenant_id FROM telematics_devices`,
      );
      await client.query('COMMIT');
      for (const row of res.rows) {
        map.set(row.unique_id.trim(), row.tenant_id);
      }
      return map;
    } catch {
      await client.query('ROLLBACK').catch(() => null);
      return map;
    } finally {
      client.release();
    }
  }

  private async recordGatewaySyncStatus(
    gatewayId: string | undefined,
    status: 'SUCCESS' | 'PARTIAL' | 'ERROR',
    summary: string,
  ): Promise<void> {
    const pool = this.db.getPool();
    if (!pool || !gatewayId) return;
    await pool
      .query(
        `UPDATE platform_telematics_gateways
         SET last_sync_at = NOW(), last_sync_status = $1, last_sync_summary = $2, updated_at = NOW()
         WHERE id = $3`,
        [status, summary.slice(0, 500), gatewayId],
      )
      .catch(() => null);
  }

  private async resolveFlespiDeviceTypeId(
    config: ResolvedGatewaySyncConfig,
    modelHint?: string,
    overrideTypeId?: number,
  ): Promise<number> {
    if (overrideTypeId && overrideTypeId > 0) return overrideTypeId;
    if (config.flespiDeviceTypeId && config.flespiDeviceTypeId > 0) {
      return config.flespiDeviceTypeId;
    }
    if (!config.token) {
      throw new Error('Jeton API Flespi manquant pour résoudre device_type_id.');
    }

    if (!this.flespiDeviceTypesCache || this.flespiDeviceTypesCache.expiresAt < Date.now()) {
      const res = await fetch(`${config.baseUrl}/gw/device-types?fields=id,name`, {
        method: 'GET',
        headers: {
          Authorization: `FlespiToken ${config.token}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`Flespi GET /gw/device-types HTTP ${res.status}`);
      }
      const data = (await res.json()) as { result?: Array<{ id: number; name: string }> };
      this.flespiDeviceTypesCache = {
        expiresAt: Date.now() + 30 * 60 * 1000,
        items: Array.isArray(data.result) ? data.result : [],
      };
    }

    const items = this.flespiDeviceTypesCache.items;
    const hintTokens = (modelHint || 'teltonika')
      .toLowerCase()
      .split(/[\s_-]+/)
      .filter((t) => t.length >= 3);

    for (const token of hintTokens) {
      const exact = items.find((dt) => dt.name.toLowerCase().includes(token));
      if (exact) return exact.id;
    }

    const teltonikaFallback = items.find((dt) => dt.name.toLowerCase().includes('teltonika'));
    if (teltonikaFallback) return teltonikaFallback.id;
    if (items.length > 0) return items[0].id;

    throw new Error(
      'Impossible de déterminer flespi_default_device_type_id : configurez-le dans /admin/gateways.',
    );
  }

  private async fetchFlespiDevices(config: ResolvedGatewaySyncConfig): Promise<
    Array<{
      id: number;
      ident: string;
      name: string;
      deviceTypeId?: number;
      connected?: boolean;
      lastActive?: number;
      metadata?: Record<string, unknown>;
    }>
  > {
    if (!config.token) return [];

    const res = await fetch(
      `${config.baseUrl}/gw/devices/all?fields=id,name,device_type_id,configuration,metadata,connected,last_active`,
      {
        method: 'GET',
        headers: {
          Authorization: `FlespiToken ${config.token}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      },
    );

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Flespi GET /gw/devices/all HTTP ${res.status} ${text.slice(0, 120)}`);
    }

    const body = (await res.json()) as {
      result?: Array<{
        id: number;
        name?: string;
        device_type_id?: number;
        configuration?: { ident?: string };
        metadata?: Record<string, unknown>;
        connected?: boolean;
        last_active?: number;
      }>;
      errors?: Array<{ reason?: string }>;
    };

    if (Array.isArray(body.errors) && body.errors.length > 0) {
      throw new Error(body.errors[0]?.reason || 'Erreur API Flespi');
    }

    return (Array.isArray(body.result) ? body.result : [])
      .filter((d) => Boolean(d.configuration?.ident && String(d.configuration.ident).trim()))
      .map((d) => ({
        id: Number(d.id),
        ident: String(d.configuration!.ident).trim(),
        name: d.name?.trim() || String(d.configuration!.ident).trim(),
        deviceTypeId: d.device_type_id,
        connected: d.connected,
        lastActive:
          typeof d.last_active === 'number' && Number.isFinite(d.last_active)
            ? d.last_active
            : undefined,
        metadata: d.metadata,
      }));
  }

  /**
   * Tire les derniers messages Flespi (max 5 par boîtier actif) par lots concurrents bornés (10 max),
   * résout chaque boîtier en mode Fail-Closed multi-tenant, déduplique et alimente le flux temps réel SSE + TimescaleDB.
   */
  async ingestLatestMessagesForFlespiDevices(
    config: ResolvedGatewaySyncConfig,
    devices: Array<{
      id: number;
      ident: string;
      name: string;
      connected?: boolean;
      lastActive?: number;
    }>,
    options?: { targetTenantId?: string; forceBackfill?: boolean; messageCount?: number },
  ): Promise<number> {
    if (!config.token || !this.telemetryStorage || !this.normalizer || devices.length === 0) {
      return 0;
    }

    const messageCount = Math.max(1, Math.min(20, options?.messageCount ?? 5));
    const eventsToEnqueue: CanonicalTelemetryEvent[] = [];

    // 1. Ne conserver que les boîtiers déjà appairés à un actif valide (L1 cache mémoire, 0 hit SQL si inchangé)
    const boundCandidates: Array<{
      dev: (typeof devices)[number];
      resolved: { tenantId: string; vehicleId: string; deviceId?: string };
    }> = [];

    for (const dev of devices) {
      const resolved = await this.telemetryStorage.resolveImeiToVehicle(dev.ident).catch(() => null);
      if (!resolved) continue;
      if (options?.targetTenantId && resolved.tenantId !== options.targetTenantId) continue;

      const prevActive = this.lastSeenFlespiActiveByDeviceId.get(dev.id) ?? 0;
      const currentActive = dev.lastActive ?? 0;
      if (!options?.forceBackfill && currentActive > 0 && currentActive <= prevActive) {
        continue;
      }
      boundCandidates.push({ dev, resolved });
    }

    if (boundCandidates.length === 0) {
      return 0;
    }

    // 2. Récupération REST par vagues bornées (10 requêtes simultanées max) pour supporter des flottes multi-boîtiers
    const concurrency = 10;
    for (let i = 0; i < boundCandidates.length; i += concurrency) {
      const chunk = boundCandidates.slice(i, i + concurrency);
      await Promise.all(
        chunk.map(async ({ dev, resolved }) => {
          try {
            const url = `${config.baseUrl}/gw/devices/${dev.id}/messages?data=${encodeURIComponent(
              JSON.stringify({ count: messageCount, reverse: true }),
            )}`;
            const res = await fetch(url, {
              method: 'GET',
              headers: {
                Authorization: `FlespiToken ${config.token}`,
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) return;

            const body = (await res.json()) as { result?: Array<Record<string, unknown>> };
            const rawMessages = Array.isArray(body.result) ? body.result : [];
            if (rawMessages.length === 0) {
              if (dev.lastActive) {
                this.lastSeenFlespiActiveByDeviceId.set(dev.id, dev.lastActive);
              }
              return;
            }

            // Ordonner chronologiquement (du plus ancien au plus récent) pour respecter la trace GPS
            const ordered = [...rawMessages].sort((a, b) => {
              const ta = Number(a.timestamp ?? a['server.timestamp'] ?? 0);
              const tb = Number(b.timestamp ?? b['server.timestamp'] ?? 0);
              return ta - tb;
            });

            for (const msg of ordered) {
              if (!msg.ident && !msg['device.ident']) {
                msg.ident = dev.ident;
              }
              const validation = this.normalizer!.validateFlespiMessage(msg);
              if (!validation.valid) continue;

              const rawTs = Number(msg.timestamp ?? msg['server.timestamp'] ?? 0);
              const tsMs = rawTs > 1e12 ? rawTs : rawTs * 1000;
              const eventId = `poll_${Number.isFinite(tsMs) && tsMs > 0 ? Math.round(tsMs) : Date.now()}`;
              const claimed = await this.telemetryStorage!.claimIngestionIdempotency({
                provider: 'flespi',
                externalDeviceId: dev.ident,
                eventId,
                tenantId: resolved.tenantId,
                vehicleId: resolved.vehicleId,
              });
              if (!claimed) continue;

              const canonical = this.normalizer!.fromFlespiMessage(
                msg,
                resolved.tenantId,
                resolved.vehicleId,
              );
              eventsToEnqueue.push(canonical);
            }

            if (dev.lastActive) {
              this.lastSeenFlespiActiveByDeviceId.set(dev.id, dev.lastActive);
            }
          } catch (err) {
            this.logger.warn(
              `Pull Flespi /messages ignoré pour device ${dev.id}: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }),
      );
    }

    if (eventsToEnqueue.length > 0) {
      await this.telemetryStorage.enqueueCanonicalEventBatch(eventsToEnqueue);
    }

    return eventsToEnqueue.length;
  }

  /**
   * Découvre les boîtiers déclarés sur Traccar et Flespi pour le SuperAdmin SaaS
   * sans créer ni affecter de ligne côté tenant.
   */
  async discoverRemoteGatewayDevices(): Promise<
    Array<{
      provider: 'TRACCAR_SELF_HOSTED' | 'FLESPI_FAILOVER';
      externalId: number;
      uniqueId: string;
      name: string;
      model?: string;
      connected?: boolean;
      lastActiveAt?: string;
    }>
  > {
    const configs = await this.loadGatewaySyncConfigs();
    const discovered: Array<{
      provider: 'TRACCAR_SELF_HOSTED' | 'FLESPI_FAILOVER';
      externalId: number;
      uniqueId: string;
      name: string;
      model?: string;
      connected?: boolean;
      lastActiveAt?: string;
    }> = [];

    for (const cfg of configs) {
      if (!cfg.configured) continue;
      try {
        if (cfg.provider === 'TRACCAR_SELF_HOSTED') {
          const remoteDevices = await this.traccarAdapter.fetchDevices({
            baseUrl: cfg.baseUrl,
            token: cfg.token,
            username: cfg.username,
          });
          for (const d of remoteDevices) {
            discovered.push({
              provider: 'TRACCAR_SELF_HOSTED',
              externalId: Number(d.id),
              uniqueId: d.uniqueId,
              name: d.name,
              model: d.model,
              connected: String(d.status).toUpperCase() === 'ONLINE',
              lastActiveAt: d.lastUpdate,
            });
          }
        } else if (cfg.provider === 'FLESPI_FAILOVER') {
          const remoteDevices = await this.fetchFlespiDevices(cfg);
          for (const d of remoteDevices) {
            discovered.push({
              provider: 'FLESPI_FAILOVER',
              externalId: Number(d.id),
              uniqueId: d.ident,
              name: d.name,
              model:
                typeof d.metadata?.model === 'string' && d.metadata.model.trim()
                  ? d.metadata.model.trim()
                  : undefined,
              connected: d.connected,
              lastActiveAt: d.lastActive
                ? new Date(d.lastActive * 1000).toISOString()
                : undefined,
            });
          }
        }
      } catch (err) {
        this.logger.warn(
          `Découverte passerelle ${cfg.provider} impossible: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return discovered;
  }

  /**
   * Boucle de scrutation REST Flespi (tolérante au NAT/localhost sans IP publique ni tunnel).
   */
  async pollFlespiTelemetryIfEnabled(): Promise<number> {
    if (this.isPollingFlespi) return 0;
    this.isPollingFlespi = true;
    try {
      const configs = await this.loadGatewaySyncConfigs();
      const flespiCfg = configs.find((c) => c.provider === 'FLESPI_FAILOVER');
      if (!flespiCfg || !flespiCfg.enabled || !flespiCfg.configured) {
        return 0;
      }
      const remoteDevices = await this.fetchFlespiDevices(flespiCfg);
      return await this.ingestLatestMessagesForFlespiDevices(flespiCfg, remoteDevices);
    } catch (err) {
      this.logger.warn(
        `Polling REST Flespi ignoré: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 0;
    } finally {
      this.isPollingFlespi = false;
    }
  }

  private async upsertFlespiDevice(
    config: ResolvedGatewaySyncConfig,
    tenantId: string,
    device: { uniqueId: string; name: string; model?: string },
    overrideDeviceTypeId?: number,
  ): Promise<{ id: number; deviceTypeId: number }> {
    if (!config.token) {
      throw new Error('Jeton REST Flespi non configuré.');
    }

    // 1. Lookup par ident
    const lookupRes = await fetch(
      `${config.baseUrl}/gw/devices/configuration.ident=${encodeURIComponent(device.uniqueId)}?fields=id,name,device_type_id,configuration`,
      {
        method: 'GET',
        headers: {
          Authorization: `FlespiToken ${config.token}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      },
    );

    let flespiDeviceId: number | null = null;
    let resolvedTypeId = overrideDeviceTypeId || config.flespiDeviceTypeId || 0;

    if (lookupRes.ok) {
      const lookupBody = (await lookupRes.json()) as {
        result?: Array<{ id: number; device_type_id?: number }>;
      };
      if (Array.isArray(lookupBody.result) && lookupBody.result.length > 0) {
        flespiDeviceId = Number(lookupBody.result[0].id);
        resolvedTypeId = Number(lookupBody.result[0].device_type_id || resolvedTypeId);
      }
    }

    if (!flespiDeviceId) {
      resolvedTypeId = await this.resolveFlespiDeviceTypeId(
        config,
        device.model,
        overrideDeviceTypeId,
      );
      const createRes = await fetch(`${config.baseUrl}/gw/devices`, {
        method: 'POST',
        headers: {
          Authorization: `FlespiToken ${config.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify([
          {
            name: device.name,
            device_type_id: resolvedTypeId,
            configuration: { ident: device.uniqueId },
            metadata: {
              df_tenant_id: tenantId,
              model: device.model || '',
            },
          },
        ]),
        signal: AbortSignal.timeout(8000),
      });

      if (!createRes.ok) {
        const text = await createRes.text().catch(() => '');
        throw new Error(`Flespi POST /gw/devices HTTP ${createRes.status} ${text.slice(0, 120)}`);
      }

      const createdBody = (await createRes.json()) as {
        result?: Array<{ id: number; device_type_id?: number }>;
        errors?: Array<{ reason?: string }>;
      };
      if (Array.isArray(createdBody.errors) && createdBody.errors.length > 0) {
        throw new Error(createdBody.errors[0]?.reason || 'Erreur création boîtier Flespi');
      }
      flespiDeviceId = Number(createdBody.result?.[0]?.id);
    }

    // 2. Rattachement optionnel à un Stream Flespi configuré dans Admin
    if (flespiDeviceId && config.flespiStreamId) {
      await fetch(
        `${config.baseUrl}/gw/streams/${config.flespiStreamId}/devices/${flespiDeviceId}`,
        {
          method: 'POST',
          headers: {
            Authorization: `FlespiToken ${config.token}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        },
      ).catch((err) => {
        this.logger.warn(
          `Avertissement rattachement stream Flespi #${config.flespiStreamId} pour device ${flespiDeviceId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }

    return { id: flespiDeviceId!, deviceTypeId: resolvedTypeId };
  }

  /**
   * Synchronise (Pull Traccar/Flespi → DB tenant) les boîtiers déjà déclarés côté passerelles.
   * Respecte strictement l'isolation multi-tenant (ignore tout IMEI appartenant à un autre tenant).
   */
  async syncDevicesForTenant(tenantId: string): Promise<TelematicsSyncReport> {
    const configs = await this.loadGatewaySyncConfigs();
    const globalOwners = await this.getGlobalImeiOwnerMap();
    const providers: GatewaySyncProviderReport[] = [];
    let totalSynced = 0;

    for (const cfg of configs) {
      const report: GatewaySyncProviderReport = {
        provider: cfg.provider,
        configured: cfg.configured,
        enabled: cfg.enabled,
        pulledCount: 0,
        createdInDbCount: 0,
        updatedInDbCount: 0,
        skippedCrossTenantCount: 0,
        pushedCount: 0,
        errors: [],
      };

      if (!cfg.enabled || !cfg.configured) {
        providers.push(report);
        continue;
      }

      try {
        if (cfg.provider === 'TRACCAR_SELF_HOSTED') {
          const remoteDevices = await this.traccarAdapter.fetchDevices({
            baseUrl: cfg.baseUrl,
            token: cfg.token,
            username: cfg.username,
          });
          report.pulledCount = remoteDevices.length;

          await this.db.withTenantContext(tenantId, async (client) => {
            for (const dev of remoteDevices) {
              const taggedTenant =
                typeof dev.attributes?.df_tenant_id === 'string'
                  ? dev.attributes.df_tenant_id
                  : null;
              const existingOwner = globalOwners.get(dev.uniqueId);

              if ((taggedTenant && taggedTenant !== tenantId) || (existingOwner && existingOwner !== tenantId)) {
                report.skippedCrossTenantCount++;
                continue;
              }

              const existedForTenant = existingOwner === tenantId;
              await client.query(
                `INSERT INTO telematics_devices (tenant_id, unique_id, name, model, traccar_id, status, last_update, attributes)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 ON CONFLICT (tenant_id, unique_id) DO UPDATE
                 SET name = EXCLUDED.name,
                     model = COALESCE(EXCLUDED.model, telematics_devices.model),
                     traccar_id = COALESCE(EXCLUDED.traccar_id, telematics_devices.traccar_id),
                     status = EXCLUDED.status,
                     last_update = COALESCE(EXCLUDED.last_update, telematics_devices.last_update),
                     attributes = COALESCE(telematics_devices.attributes, '{}'::jsonb) || EXCLUDED.attributes`,
                [
                  tenantId,
                  dev.uniqueId,
                  dev.name,
                  dev.model || null,
                  dev.id || null,
                  dev.status,
                  dev.lastUpdate || null,
                  JSON.stringify({ syncedFrom: 'TRACCAR_SELF_HOSTED', traccarId: dev.id }),
                ],
              );

              if (existedForTenant) report.updatedInDbCount++;
              else {
                report.createdInDbCount++;
                globalOwners.set(dev.uniqueId, tenantId);
              }
              totalSynced++;
              await this.telemetryStorage?.invalidateImeiCache(dev.uniqueId);
            }
          });

          // Backfill des dernières positions Traccar déjà connues pour les boîtiers appairés du tenant
          if (
            typeof this.traccarAdapter.fetchLatestPositions === 'function' &&
            this.telemetryStorage
          ) {
            const latestPositions = await this.traccarAdapter
              .fetchLatestPositions({
                baseUrl: cfg.baseUrl,
                token: cfg.token,
                username: cfg.username,
              })
              .catch(() => []);
            if (latestPositions.length > 0) {
              const posByTraccarDeviceId = new Map<number, (typeof latestPositions)[number]>();
              for (const pos of latestPositions) {
                posByTraccarDeviceId.set(pos.deviceId, pos);
              }
              for (const dev of remoteDevices) {
                const pos = posByTraccarDeviceId.get(dev.id);
                if (!pos) continue;
                const resolved = await this.telemetryStorage
                  .resolveImeiToVehicle(dev.uniqueId)
                  .catch(() => null);
                if (!resolved || resolved.tenantId !== tenantId) continue;

                const attrs = pos.attributes || {};
                const speedKmh = Number(((pos.speed || 0) * 1.852).toFixed(2));
                const rpm =
                  attrs.rpm != null && Number.isFinite(Number(attrs.rpm))
                    ? Math.round(Number(attrs.rpm))
                    : null;
                const ignitionOn = Boolean(attrs.ignition ?? (rpm != null && rpm > 400));
                const odomMeters = attrs.obdOdometer ?? attrs.totalDistance;
                const batteryMv =
                  attrs.power != null && Number.isFinite(Number(attrs.power))
                    ? Math.round(Number(attrs.power) * 1000)
                    : null;

                await this.telemetryStorage
                  .persistCanonicalEvent({
                    time: new Date(pos.fixTime).toISOString(),
                    tenantId: resolved.tenantId,
                    vehicleId: resolved.vehicleId,
                    deviceImei: dev.uniqueId,
                    sourceProvider: 'TRACCAR' as never,
                    latitude: pos.latitude,
                    longitude: pos.longitude,
                    altitudeM: pos.altitude ?? 0,
                    speedKmh,
                    headingDeg: pos.course ?? 0,
                    ignitionOn,
                    engineState: (!ignitionOn
                      ? 'OFF'
                      : speedKmh < 2.5
                        ? 'IDLE'
                        : 'ON') as never,
                    odometerKm:
                      odomMeters != null && Number.isFinite(Number(odomMeters))
                        ? Number((Number(odomMeters) / 1000).toFixed(3))
                        : null,
                    engineHoursSec:
                      attrs.hours != null && Number.isFinite(Number(attrs.hours))
                        ? Math.round(Number(attrs.hours) / 1000)
                        : null,
                    engineRpm: rpm,
                    engineLoadPct:
                      attrs.engineLoad != null ? Math.round(Number(attrs.engineLoad)) : null,
                    coolantTempC:
                      attrs.coolantTemp != null ? Math.round(Number(attrs.coolantTemp)) : null,
                    ambientTempC:
                      attrs.ambientTemp != null ? Math.round(Number(attrs.ambientTemp)) : null,
                    batteryMv,
                    fuelLevelPct: attrs.fuel != null ? Number(attrs.fuel) : null,
                    fuelUsedTotalL:
                      attrs.fuelUsed != null ? Number(attrs.fuelUsed) : null,
                    defLevelPct: attrs.adBlue != null ? Number(attrs.adBlue) : null,
                    ptoEngaged: Boolean(attrs.pto),
                    harshEvent: null,
                    dtcCodes: Array.isArray(attrs.dtcs) ? attrs.dtcs.map(String) : [],
                    extraIotSensors: {
                      ...(attrs.sat != null ? { satellitesCount: Number(attrs.sat) } : {}),
                      ...(attrs.hdop != null ? { hdop: Number(attrs.hdop) } : {}),
                      ...(attrs.rssi != null ? { gsmSignalLevel: Number(attrs.rssi) } : {}),
                    },
                    needsFlespiFailover: false,
                  })
                  .catch(() => null);
              }
            }
          }
        } else if (cfg.provider === 'FLESPI_FAILOVER') {
          const remoteDevices = await this.fetchFlespiDevices(cfg);
          report.pulledCount = remoteDevices.length;

          await this.db.withTenantContext(tenantId, async (client) => {
            for (const dev of remoteDevices) {
              const taggedTenant =
                typeof dev.metadata?.df_tenant_id === 'string'
                  ? dev.metadata.df_tenant_id
                  : null;
              const existingOwner = globalOwners.get(dev.ident);

              if ((taggedTenant && taggedTenant !== tenantId) || (existingOwner && existingOwner !== tenantId)) {
                report.skippedCrossTenantCount++;
                continue;
              }

              const existedForTenant = existingOwner === tenantId;
              const modelFromMeta =
                typeof dev.metadata?.model === 'string' && dev.metadata.model.trim()
                  ? dev.metadata.model.trim()
                  : null;
              await client.query(
                `INSERT INTO telematics_devices (tenant_id, unique_id, name, model, status, attributes)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 ON CONFLICT (tenant_id, unique_id) DO UPDATE
                 SET name = EXCLUDED.name,
                     model = COALESCE(EXCLUDED.model, telematics_devices.model),
                     status = EXCLUDED.status,
                     attributes = COALESCE(telematics_devices.attributes, '{}'::jsonb) || EXCLUDED.attributes`,
                [
                  tenantId,
                  dev.ident,
                  dev.name,
                  modelFromMeta,
                  dev.connected ? DeviceStatus.ONLINE : DeviceStatus.UNKNOWN,
                  JSON.stringify({
                    syncedFrom: 'FLESPI_FAILOVER',
                    flespiDeviceId: dev.id,
                    flespiDeviceTypeId: dev.deviceTypeId ?? null,
                  }),
                ],
              );

              if (existedForTenant) report.updatedInDbCount++;
              else {
                report.createdInDbCount++;
                globalOwners.set(dev.ident, tenantId);
              }
              totalSynced++;
              await this.telemetryStorage?.invalidateImeiCache(dev.ident);
            }
          });

          // Backfill immédiat des dernières positions/trames Flespi pour les boîtiers appairés du tenant
          await this.ingestLatestMessagesForFlespiDevices(cfg, remoteDevices, {
            targetTenantId: tenantId,
            forceBackfill: true,
          });
        }

        await this.recordGatewaySyncStatus(
          cfg.id,
          report.errors.length > 0 ? 'PARTIAL' : 'SUCCESS',
          `Importés: ${report.createdInDbCount}, Mis à jour: ${report.updatedInDbCount}, Ignorés (autres tenants): ${report.skippedCrossTenantCount}`,
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        report.errors.push(msg);
        await this.recordGatewaySyncStatus(cfg.id, 'ERROR', msg);
      }

      providers.push(report);
    }

    return {
      syncedAt: new Date().toISOString(),
      totalDevicesSynced: totalSynced,
      providers,
    };
  }

  /**
   * Pousse (Provisioning Push) un boîtier créé localement vers les passerelles Traccar / Flespi actives & configurées.
   * Ne bloque jamais la création locale en cas d'indisponibilité réseau externe (retourne les avertissements).
   */
  async pushDeviceToConfiguredGateways(
    tenantId: string,
    device: TelematicsDevice,
    options?: { flespiDeviceTypeId?: number },
  ): Promise<{ pushedProviders: string[]; warnings: string[] }> {
    const configs = await this.loadGatewaySyncConfigs();
    const pushedProviders: string[] = [];
    const warnings: string[] = [];

    for (const cfg of configs) {
      if (!cfg.enabled || !cfg.configured) continue;

      try {
        if (cfg.provider === 'TRACCAR_SELF_HOSTED') {
          const remote = await this.traccarAdapter.upsertDevice(
            {
              uniqueId: device.uniqueId,
              name: device.name,
              model: device.model,
              attributes: { df_tenant_id: tenantId },
            },
            {
              baseUrl: cfg.baseUrl,
              token: cfg.token,
              username: cfg.username,
            },
          );
          if (remote?.id) {
            await this.db.withTenantContext(tenantId, async (client) => {
              await client.query(
                `UPDATE telematics_devices
                 SET traccar_id = $1,
                     attributes = COALESCE(attributes, '{}'::jsonb) || $2::jsonb
                 WHERE id = $3 AND tenant_id = $4`,
                [
                  remote.id,
                  JSON.stringify({ syncedToTraccarAt: new Date().toISOString(), traccarId: remote.id }),
                  device.id,
                  tenantId,
                ],
              );
            });
            pushedProviders.push('TRACCAR_SELF_HOSTED');
          }
        } else if (cfg.provider === 'FLESPI_FAILOVER') {
          const remote = await this.upsertFlespiDevice(
            cfg,
            tenantId,
            {
              uniqueId: device.uniqueId,
              name: device.name,
              model: device.model,
            },
            options?.flespiDeviceTypeId,
          );
          if (remote?.id) {
            await this.db.withTenantContext(tenantId, async (client) => {
              await client.query(
                `UPDATE telematics_devices
                 SET attributes = COALESCE(attributes, '{}'::jsonb) || $1::jsonb
                 WHERE id = $2 AND tenant_id = $3`,
                [
                  JSON.stringify({
                    syncedToFlespiAt: new Date().toISOString(),
                    flespiDeviceId: remote.id,
                    flespiDeviceTypeId: remote.deviceTypeId,
                  }),
                  device.id,
                  tenantId,
                ],
              );
            });
            pushedProviders.push('FLESPI_FAILOVER');
          }
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`${cfg.provider}: ${msg}`);
      }
    }

    return { pushedProviders, warnings };
  }
}

