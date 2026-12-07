import { Injectable, OnModuleDestroy, Logger, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { CanonicalTelemetryEvent } from '../dto/telemetry-ingestion.dto';
import { DatabaseService } from '../../database/database.service';
import { StatefulJ1939EngineService } from './stateful-j1939-engine.service';
import { CusumLegalClerkService } from './cusum-legal-clerk.service';
import { EngineRulesConfigService } from '../../engine-rules/engine-rules.service';
import { OperationalEvidenceService } from '../../evidence/operational-evidence.service';
import { EvidenceLevel } from '../../decisions/decisions.service';

export interface ResolvedImeiBinding {
  tenantId: string;
  vehicleId: string;
  deviceId?: string;
  targetTable?: 'assets' | 'vehicles';
}

export type ImeiDiagnosticStatus =
  | 'BOUND'
  | 'DEVICE_NOT_MOUNTED_ON_VEHICLE'
  | 'PENDING_ADMIN_APPROVAL'
  | 'DEVICE_DISABLED'
  | 'UNKNOWN_IMEI'
  | 'AMBIGUOUS_BINDING'
  | 'DB_ERROR';

export interface ImeiResolutionDiagnostic {
  status: ImeiDiagnosticStatus;
  binding?: ResolvedImeiBinding;
  deviceId?: string;
  tenantId?: string;
  deviceStatus?: string;
  errorCode?: string;
  errorMessage?: string;
  messageFr: string;
}

export interface GatewayRuntimeConfig {
  providerType: string;
  ingestionEnabled: boolean;
  canDecodingEnabled: boolean;
  ingestionMode: string;
  webhookTokenHash: string | null;
}

export interface BatchPersistResult {
  totalReceived: number;
  insertedCount: number;
  durationMs: number;
  hotPathUpdated: boolean;
}

export interface VehicleDigitalTwinState {
  vehicleId: string;
  tenantId: string;
  lastSeenUtc: string;
  sourceProvider: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  engineState: string;
  odometerKm: number;
  fuelLevelPct: number;
  batteryMv: number;
  oilPressureKpa?: number;
  fuelRateLPerHour?: number;
  retarderTorquePct?: number;
}

interface PendingBatchItem {
  event: CanonicalTelemetryEvent;
  resolve: () => void;
  reject: (err: unknown) => void;
}

@Injectable()
export class TelemetryStorageService implements OnModuleDestroy {
  private readonly logger = new Logger(TelemetryStorageService.name);
  private readonly redis: Redis;
  private pgPool: Pool | null = null;
  private readonly liveStreamEmitter = new EventEmitter();
  private readonly gatewayConfigCache = new Map<
    string,
    { config: GatewayRuntimeConfig; expiresAt: number }
  >();
  private readonly imeiLookupCache = new Map<
    string,
    { value: ResolvedImeiBinding | null; expiresAt: number }
  >();
  private readonly maxImeiCacheEntries = 10000;
  private microBatchQueue: PendingBatchItem[] = [];
  private microBatchTimer: NodeJS.Timeout | null = null;
  private isFlushingBatch = false;
  private readonly microBatchWindowMs = Number(process.env.TELEMETRY_BATCH_WINDOW_MS || 120);
  private readonly microBatchMaxSize = Number(process.env.TELEMETRY_BATCH_MAX_SIZE || 100);

  constructor(
    @Optional() private readonly databaseService?: DatabaseService,
    @Optional() private readonly j1939Engine?: StatefulJ1939EngineService,
    @Optional() private readonly evidenceService?: OperationalEvidenceService,
    @Optional() private readonly cusumClerk?: CusumLegalClerkService,
    @Optional() private readonly engineRules?: EngineRulesConfigService,
  ) {
    this.liveStreamEmitter.setMaxListeners(200);
    const redisUrl =
      process.env.REDIS_URL ||
      (process.env.REDIS_HOST
        ? `redis://${process.env.REDIS_PASSWORD ? `:${encodeURIComponent(process.env.REDIS_PASSWORD)}@` : ''}${process.env.REDIS_HOST}:${process.env.REDIS_PORT || '6379'}`
        : 'redis://localhost:6380');

    this.redis = new Redis(redisUrl, {
      lazyConnect: true,
      connectTimeout: 1500,
      commandTimeout: 1500,
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      enableOfflineQueue: false,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 500, 2000)),
    });
    this.redis.on('error', (err) => {
      this.logger.warn(`Redis indisponible (bascule PostgreSQL/mémoire): ${err.message}`);
    });
    if (process.env.NODE_ENV !== 'test') {
      this.redis.connect().catch(() => null);
    }
  }

  private getPgPool(): Pool {
    const managedPool = this.databaseService?.getPool?.();
    if (managedPool) {
      return managedPool;
    }
    if (!this.pgPool) {
      const dbUrl =
        process.env.DATABASE_RUNTIME_URL ||
        this.databaseService?.getRuntimeConnectionString?.() ||
        process.env.DATABASE_URL ||
        (process.env.DATABASE_HOST && process.env.DATABASE_USER && process.env.DATABASE_NAME
          ? `postgresql://${encodeURIComponent(process.env.DATABASE_USER)}${process.env.DATABASE_PASSWORD ? `:${encodeURIComponent(process.env.DATABASE_PASSWORD)}` : ''}@${process.env.DATABASE_HOST}:${process.env.DATABASE_PORT || '5432'}/${encodeURIComponent(process.env.DATABASE_NAME)}`
          : 'postgresql://docteurflotte:docteurflotte_dev_password_local_only@localhost:5434/docteurflotte_dev');
      this.pgPool = new Pool({
        connectionString: dbUrl,
        max: Number(process.env.TELEMETRY_PG_POOL_MAX || 40),
      });
    }
    return this.pgPool;
  }

  private resetFallbackPoolIfFatal(err: unknown): void {
    if (!this.pgPool) return;
    const code = (err as { code?: string } | null)?.code;
    const msg = err instanceof Error ? err.message : String(err);
    if (
      code === '28P01' ||
      code === '57P01' ||
      code === 'ECONNREFUSED' ||
      /password authentication failed/i.test(msg)
    ) {
      const stale = this.pgPool;
      this.pgPool = null;
      stale.end().catch(() => null);
    }
  }

  async onModuleDestroy() {
    if (this.microBatchTimer) {
      clearTimeout(this.microBatchTimer);
      this.microBatchTimer = null;
    }
    await this.flushMicroBatch().catch(() => null);
    if (this.redis.status === 'ready' || typeof this.redis.disconnect !== 'function') {
      if (typeof this.redis.quit === 'function') {
        await this.redis.quit().catch(() => null);
      }
    } else {
      this.redis.disconnect();
    }
    if (this.pgPool) {
      await this.pgPool.end().catch(() => null);
    }
  }

  subscribeTenantTelemetry(
    tenantId: string,
    listener: (events: CanonicalTelemetryEvent[]) => void,
  ): () => void {
    const channel = `tenant:${tenantId}`;
    this.liveStreamEmitter.on(channel, listener);
    return () => {
      this.liveStreamEmitter.off(channel, listener);
    };
  }

  private emitLiveEventsByTenant(events: CanonicalTelemetryEvent[]): void {
    if (!events || events.length === 0) return;
    const grouped = new Map<string, CanonicalTelemetryEvent[]>();
    for (const evt of events) {
      const list = grouped.get(evt.tenantId);
      if (list) list.push(evt);
      else grouped.set(evt.tenantId, [evt]);
    }
    grouped.forEach((tenantEvents, tenantId) => {
      this.liveStreamEmitter.emit(`tenant:${tenantId}`, tenantEvents);
    });
  }

  async enqueueCanonicalEvent(event: CanonicalTelemetryEvent): Promise<void> {
    await this.enqueueCanonicalEventBatch([event]);
  }

  async enqueueCanonicalEventBatch(events: CanonicalTelemetryEvent[]): Promise<void> {
    if (!events || events.length === 0) return;
    // Diffusion temps réel immédiate vers les cockpits SSE abonnés (zéro attente DB)
    this.emitLiveEventsByTenant(events);

    return new Promise<void>((resolve, reject) => {
      const lastIdx = events.length - 1;
      for (let i = 0; i < events.length; i++) {
        this.microBatchQueue.push({
          event: events[i],
          resolve: i === lastIdx ? resolve : () => {},
          reject: i === lastIdx ? reject : () => {},
        });
      }

      if (this.microBatchQueue.length >= this.microBatchMaxSize) {
        if (this.microBatchTimer) {
          clearTimeout(this.microBatchTimer);
          this.microBatchTimer = null;
        }
        void this.flushMicroBatch();
      } else if (!this.microBatchTimer) {
        this.microBatchTimer = setTimeout(() => {
          this.microBatchTimer = null;
          void this.flushMicroBatch();
        }, this.microBatchWindowMs);
      }
    });
  }

  private async flushMicroBatch(): Promise<void> {
    if (this.isFlushingBatch || this.microBatchQueue.length === 0) return;
    this.isFlushingBatch = true;
    const batchItems = this.microBatchQueue.splice(0, this.microBatchMaxSize);
    try {
      await this.persistCanonicalEventBatch(batchItems.map((b) => b.event));
      for (const item of batchItems) {
        item.resolve();
      }
    } catch (err) {
      for (const item of batchItems) {
        item.reject(err);
      }
    } finally {
      this.isFlushingBatch = false;
      if (this.microBatchQueue.length > 0 && !this.microBatchTimer) {
        if (this.microBatchQueue.length >= this.microBatchMaxSize) {
          void this.flushMicroBatch();
        } else {
          this.microBatchTimer = setTimeout(() => {
            this.microBatchTimer = null;
            void this.flushMicroBatch();
          }, this.microBatchWindowMs);
        }
      }
    }
  }

  private async safeRedisDel(key: string): Promise<void> {
    if (this.redis.status !== 'ready') return;
    try {
      await Promise.race([
        this.redis.del(key),
        new Promise<void>((resolve) => setTimeout(resolve, 1000)),
      ]);
    } catch {
      // Ignorer si Redis hors ligne : le TTL expirera naturellement
    }
  }

  /**
   * Garantit l'idempotence distribuée (Redis SET NX + table PostgreSQL telemetry_ingestion_receipts).
   * Retourne true si l'événement doit être traité, false s'il s'agit d'un doublon/rejeu.
   */
  async claimIngestionIdempotency(params: {
    provider: string;
    externalDeviceId: string;
    eventId: string;
    tenantId: string;
    vehicleId?: string;
  }): Promise<boolean> {
    const redisKey = `df:idemp:${params.provider}:${params.externalDeviceId}:${params.eventId}`;
    if (this.redis.status === 'ready') {
      try {
        const claimedRedis = await this.redis.set(redisKey, '1', 'EX', 86400, 'NX');
        if (claimedRedis !== 'OK') {
          return false;
        }
      } catch {
        // Si Redis est indisponible, l'unicité PostgreSQL reste garante
      }
    }

    const client = await this.getPgPool().connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);
      await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', params.tenantId]);
      const res = await client.query(
        `INSERT INTO telemetry_ingestion_receipts (tenant_id, vehicle_id, provider, external_device_id, event_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (provider, external_device_id, event_id) DO NOTHING
         RETURNING id`,
        [
          params.tenantId,
          params.vehicleId || null,
          params.provider,
          params.externalDeviceId,
          params.eventId,
        ],
      );
      await client.query('COMMIT');
      return (res.rowCount ?? 0) > 0;
    } catch (err: unknown) {
      await client.query('ROLLBACK').catch(() => null);
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Vérification idempotence DB fallback (${params.eventId}): ${msg}`);
      return true;
    } finally {
      client.release();
    }
  }

  async invalidateGatewayConfigCache(providerType?: string): Promise<void> {
    if (providerType) {
      this.gatewayConfigCache.delete(providerType);
      await this.safeRedisDel(`df:gateway:config:${providerType}`);
    } else {
      this.gatewayConfigCache.clear();
    }
  }

  async getGatewayRuntimeConfig(
    providerType: 'TRACCAR_SELF_HOSTED' | 'FLESPI_FAILOVER',
  ): Promise<GatewayRuntimeConfig> {
    const now = Date.now();
    const cachedMem = this.gatewayConfigCache.get(providerType);
    if (cachedMem && cachedMem.expiresAt > now) {
      return cachedMem.config;
    }

    const defaultConfig: GatewayRuntimeConfig = {
      providerType,
      ingestionEnabled: true,
      canDecodingEnabled: true,
      ingestionMode: 'GPS_AND_CAN',
      webhookTokenHash: null,
    };

    try {
      const redisCached = await this.redis
        .get(`df:gateway:config:${providerType}`)
        .catch(() => null);
      if (redisCached) {
        const parsed = JSON.parse(redisCached) as GatewayRuntimeConfig;
        this.gatewayConfigCache.set(providerType, { config: parsed, expiresAt: now + 15_000 });
        return parsed;
      }

      const res = await this.getPgPool().query(
        `SELECT
           provider_type,
           COALESCE(ingestion_enabled, TRUE) AS ingestion_enabled,
           COALESCE(can_decoding_enabled, TRUE) AS can_decoding_enabled,
           COALESCE(ingestion_mode, 'GPS_AND_CAN') AS ingestion_mode,
           webhook_token_hash
         FROM platform_telematics_gateways
         WHERE provider_type = $1
         LIMIT 1`,
        [providerType],
      );

      if ((res.rowCount ?? 0) === 0) {
        this.gatewayConfigCache.set(providerType, {
          config: defaultConfig,
          expiresAt: now + 15_000,
        });
        return defaultConfig;
      }

      const row = res.rows[0] as {
        provider_type: string;
        ingestion_enabled: boolean;
        can_decoding_enabled: boolean;
        ingestion_mode: string;
        webhook_token_hash: string | null;
      };
      const config: GatewayRuntimeConfig = {
        providerType: row.provider_type,
        ingestionEnabled: Boolean(row.ingestion_enabled),
        canDecodingEnabled: Boolean(row.can_decoding_enabled),
        ingestionMode: row.ingestion_mode || 'GPS_AND_CAN',
        webhookTokenHash: row.webhook_token_hash || null,
      };
      this.gatewayConfigCache.set(providerType, { config, expiresAt: now + 15_000 });
      await this.redis
        .setex(`df:gateway:config:${providerType}`, 15, JSON.stringify(config))
        .catch(() => null);
      return config;
    } catch {
      return defaultConfig;
    }
  }

  async invalidateImeiCache(imei: string): Promise<void> {
    const normalizedImei = imei?.trim();
    if (!normalizedImei) return;
    this.imeiLookupCache.delete(normalizedImei);
    await this.safeRedisDel(`lookup:imei:${normalizedImei}`);
  }

  private setImeiL1Cache(imei: string, value: ResolvedImeiBinding | null, ttlMs: number): void {
    if (this.imeiLookupCache.size >= this.maxImeiCacheEntries) {
      const oldestKey = this.imeiLookupCache.keys().next().value;
      if (oldestKey) this.imeiLookupCache.delete(oldestKey);
    }
    this.imeiLookupCache.set(imei, { value, expiresAt: Date.now() + ttlMs });
  }

  async resolveImeiToVehicle(imei: string): Promise<ResolvedImeiBinding | null> {
    const diag = await this.resolveImeiDiagnostic(imei);
    return diag.status === 'BOUND' && diag.binding ? diag.binding : null;
  }

  /**
   * Résout un IMEI vers son véhicule actif ou retourne un diagnostic précis
   * distinguant une erreur d'infrastructure PostgreSQL d'un boîtier non embarqué,
   * en attente de validation Admin SaaS, désactivé ou inconnu.
   */
  async resolveImeiDiagnostic(imei: string): Promise<ImeiResolutionDiagnostic> {
    const normalizedImei = imei?.trim();
    if (!normalizedImei || normalizedImei.length < 3) {
      return {
        status: 'UNKNOWN_IMEI',
        messageFr: 'Identifiant IMEI manquant ou invalide.',
      };
    }

    const memCached = this.imeiLookupCache.get(normalizedImei);
    if (memCached && memCached.expiresAt > Date.now()) {
      if (memCached.value) {
        return {
          status: 'BOUND',
          binding: memCached.value,
          messageFr: 'Boîtier embarqué et appairé à un actif.',
        };
      }
    }

    const cacheKey = `lookup:imei:${normalizedImei}`;
    try {
      if (this.redis.status === 'ready') {
        const cached = await this.redis.get(cacheKey).catch(() => null);
        if (cached) {
          const parsed = JSON.parse(cached) as ResolvedImeiBinding;
          this.setImeiL1Cache(normalizedImei, parsed, 30_000);
          return {
            status: 'BOUND',
            binding: parsed,
            messageFr: 'Boîtier embarqué et appairé à un actif.',
          };
        }
      }

      const client = await this.getPgPool().connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);

        // 1. Priorité au registre actif SaaS : telematics_devices + asset_device_bindings + assets
        // Invariant DEVICE -> ASSET -> TENANT vérifié strictement et rejet en cas d'ambiguïté.
        const assetBindingRes = await client.query(
          `SELECT
             d.tenant_id::text AS "tenantId",
             b.asset_id::text AS "vehicleId",
             d.id::text AS "deviceId"
           FROM telematics_devices d
           INNER JOIN asset_device_bindings b
             ON b.device_id = d.id
            AND b.tenant_id = d.tenant_id
            AND b.is_active = TRUE
            AND b.approval_status = 'APPROVED'
           INNER JOIN assets a
             ON a.id = b.asset_id
            AND a.tenant_id = d.tenant_id
           WHERE d.unique_id = $1
             AND UPPER(COALESCE(d.status, 'ONLINE')) NOT IN ('DISABLED', 'INACTIVE', 'REVOKED')
           LIMIT 2;`,
          [normalizedImei],
        );

        if ((assetBindingRes.rowCount ?? 0) > 1) {
          await client.query('COMMIT');
          this.logger.warn(
            `SÉCURITÉ : IMEI ${normalizedImei.slice(0, 6)}*** résolu vers plusieurs actifs/tenants actifs — rejet fail-closed.`,
          );
          return {
            status: 'AMBIGUOUS_BINDING',
            messageFr: `Conflit multi-actifs détecté pour le boîtier ${normalizedImei} (rejet fail-closed).`,
          };
        }

        if (assetBindingRes.rowCount === 1) {
          await client.query('COMMIT');
          const row = assetBindingRes.rows[0] as {
            tenantId: string;
            vehicleId: string;
            deviceId: string;
          };
          const resolved: ResolvedImeiBinding = {
            tenantId: row.tenantId,
            vehicleId: row.vehicleId,
            deviceId: row.deviceId,
            targetTable: 'assets',
          };
          this.setImeiL1Cache(normalizedImei, resolved, 30_000);
          if (this.redis.status === 'ready') {
            await this.redis.setex(cacheKey, 60, JSON.stringify(resolved)).catch(() => null);
          }
          return {
            status: 'BOUND',
            binding: resolved,
            messageFr: 'Boîtier embarqué et appairé à un actif.',
          };
        }

        // 2. Fallback vers la table historique vehicles.device_imei
        const vehicleRes = await client.query(
          `SELECT tenant_id::text AS "tenantId", id::text AS "vehicleId"
           FROM vehicles WHERE device_imei = $1 LIMIT 2;`,
          [normalizedImei],
        );

        if ((vehicleRes.rowCount ?? 0) === 1) {
          await client.query('COMMIT');
          const { tenantId, vehicleId } = vehicleRes.rows[0] as { tenantId: string; vehicleId: string };
          const resolved: ResolvedImeiBinding = {
            tenantId,
            vehicleId,
            targetTable: 'vehicles',
          };
          this.setImeiL1Cache(normalizedImei, resolved, 30_000);
          if (this.redis.status === 'ready') {
            await this.redis.setex(cacheKey, 60, JSON.stringify(resolved)).catch(() => null);
          }
          return {
            status: 'BOUND',
            binding: resolved,
            messageFr: 'Boîtier rattaché via registre historique véhicule.',
          };
        }

        // 3. Diagnostic fin : le module existe-t-il dans telematics_devices sans être embarqué ?
        const devDiagRes = await client.query<{
          deviceId: string;
          tenantId: string;
          status: string;
          approvalStatus: string | null;
          isActive: boolean | null;
        }>(
          `SELECT
             d.id::text AS "deviceId",
             d.tenant_id::text AS "tenantId",
             COALESCE(d.status, 'ONLINE') AS "status",
             b.approval_status AS "approvalStatus",
             b.is_active AS "isActive"
           FROM telematics_devices d
           LEFT JOIN asset_device_bindings b
             ON b.device_id = d.id
            AND b.tenant_id = d.tenant_id
           WHERE d.unique_id = $1
           ORDER BY b.created_at DESC NULLS LAST
           LIMIT 1;`,
          [normalizedImei],
        );
        await client.query('COMMIT');
        this.setImeiL1Cache(normalizedImei, null, 5_000);

        if ((devDiagRes.rowCount ?? 0) === 0) {
          return {
            status: 'UNKNOWN_IMEI',
            messageFr: `Boîtier GPS inconnu (${normalizedImei}) : non attribué par l'administrateur SaaS.`,
          };
        }

        const dev = devDiagRes.rows[0];
        const devStatusUpper = String(dev.status || 'ONLINE').toUpperCase();
        if (['DISABLED', 'INACTIVE', 'REVOKED'].includes(devStatusUpper)) {
          return {
            status: 'DEVICE_DISABLED',
            deviceId: dev.deviceId,
            tenantId: dev.tenantId,
            deviceStatus: devStatusUpper,
            messageFr: `Module GPS ${normalizedImei} désactivé ou révoqué (statut : ${devStatusUpper}).`,
          };
        }

        if (dev.approvalStatus === 'PENDING_ADMIN_APPROVAL') {
          return {
            status: 'PENDING_ADMIN_APPROVAL',
            deviceId: dev.deviceId,
            tenantId: dev.tenantId,
            deviceStatus: devStatusUpper,
            messageFr: `Module GPS ${normalizedImei} en attente de validation réglementaire par l'Admin SaaS.`,
          };
        }

        return {
          status: 'DEVICE_NOT_MOUNTED_ON_VEHICLE',
          deviceId: dev.deviceId,
          tenantId: dev.tenantId,
          deviceStatus: devStatusUpper,
          messageFr: `Module GPS ${normalizedImei} attribué à l'organisation mais non embarqué sur un véhicule actif.`,
        };
      } catch (dbErr) {
        await client.query('ROLLBACK').catch(() => null);
        throw dbErr;
      } finally {
        client.release();
      }
    } catch (err: unknown) {
      this.resetFallbackPoolIfFatal(err);
      const errorCode = (err as { code?: string } | null)?.code;
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `[ERREUR POSTGRESQL] Échec résolution boîtier ${normalizedImei} (code=${errorCode || 'UNKNOWN'}) — vérifier DATABASE_RUNTIME_URL / rôle df_runtime_app : ${msg}`,
      );
      return {
        status: 'DB_ERROR',
        errorCode,
        errorMessage: msg,
        messageFr: `Erreur base de données lors de la vérification du boîtier ${normalizedImei} (${msg}).`,
      };
    }
  }

  async getDigitalTwin(tenantId: string, vehicleId: string): Promise<VehicleDigitalTwinState | null> {
    if (!tenantId || !vehicleId) {
      this.logger.warn(`getDigitalTwin appelé sans tenantId ou vehicleId — accès refusé.`);
      return null;
    }
    const twinKey = `vehicle:twin:${tenantId}:${vehicleId}`;
    try {
      const data = await this.redis.hgetall(twinKey);
      if (!data || Object.keys(data).length === 0) {
        return null;
      }
      if (data.tenantId !== tenantId) {
        this.logger.error(
          `SÉCURITÉ : Tentative d'accès cross-tenant détectée — demandé=${tenantId}, stocké=${data.tenantId}, vehicleId=${vehicleId}`,
        );
        return null;
      }
      return {
        vehicleId,
        tenantId: data.tenantId,
        lastSeenUtc: data.lastSeenUtc,
        sourceProvider: data.sourceProvider || 'TRACCAR',
        latitude: Number(data.lat) || 0,
        longitude: Number(data.lon) || 0,
        speedKmh: Number(data.speedKmh) || 0,
        engineState: data.engineState || 'OFF',
        odometerKm: Number(data.odometerKm) || 0,
        fuelLevelPct: Number(data.fuelLevelPct) || 0,
        batteryMv: Number(data.batteryMv) || 0,
        oilPressureKpa: data.oilPressureKpa ? Number(data.oilPressureKpa) : undefined,
        fuelRateLPerHour: data.fuelRateLPerHour ? Number(data.fuelRateLPerHour) : undefined,
        retarderTorquePct: data.retarderTorquePct ? Number(data.retarderTorquePct) : undefined,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Erreur lecture Digital Twin Redis [tenant=${tenantId}, vehicle=${vehicleId}]: ${msg}`);
      return null;
    }
  }

  async persistCanonicalEvent(event: CanonicalTelemetryEvent): Promise<void> {
    await this.persistCanonicalEventBatch([event]);
  }

  async persistCanonicalEventBatch(events: CanonicalTelemetryEvent[]): Promise<BatchPersistResult> {
    if (!events || events.length === 0) {
      return { totalReceived: 0, insertedCount: 0, durationMs: 0, hotPathUpdated: false };
    }

    const startTime = Date.now();

    // 1. Hot Path Redis (uniquement si Redis prêt, sinon zéro latence bloquante)
    if (this.redis.status === 'ready') {
      try {
        const pipe = this.redis.pipeline();
        const latestEventsPerVehicle = new Map<string, CanonicalTelemetryEvent>();

        for (const evt of events) {
          const existing = latestEventsPerVehicle.get(evt.vehicleId);
          if (!existing || new Date(evt.time).getTime() > new Date(existing.time).getTime()) {
            latestEventsPerVehicle.set(evt.vehicleId, evt);
          }

          const cockpitRoom = `vehicle:cockpit:${evt.tenantId}:${evt.vehicleId}`;
          pipe.publish(cockpitRoom, JSON.stringify(evt));
        }

        latestEventsPerVehicle.forEach((evt, vehicleId) => {
          const twinKey = `vehicle:twin:${evt.tenantId}:${vehicleId}`;
          pipe.hset(twinKey, {
            vehicleId: evt.vehicleId,
            tenantId: evt.tenantId,
            lastSeenUtc: evt.time,
            sourceProvider: evt.sourceProvider,
            lat: String(evt.latitude),
            lon: String(evt.longitude),
            speedKmh: String(evt.speedKmh),
            engineState: evt.engineState,
            odometerKm: String(evt.odometerKm ?? 0),
            fuelLevelPct: String(evt.fuelLevelPct ?? -1),
            batteryMv: String(evt.batteryMv ?? 0),
            oilPressureKpa: String(evt.oilPressureKpa ?? 0),
            fuelRateLPerHour: String(evt.fuelRateLPerHour ?? 0),
            retarderTorquePct: String(evt.retarderTorquePct ?? 0),
          });
          pipe.expire(twinKey, 86400 * 3);

          const overviewRoom = `fleet:overview:${evt.tenantId}`;
          const overviewSummary = JSON.stringify({
            vehicleId: evt.vehicleId,
            lat: evt.latitude,
            lon: evt.longitude,
            speedKmh: evt.speedKmh,
            engineState: evt.engineState,
            time: evt.time,
          });
          pipe.publish(overviewRoom, overviewSummary);
        });

        await pipe.exec();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Redis Hot Path ignoré (mode dégradé PostgreSQL/SSE): ${msg}`);
      }
    }

    // 2. Cold Path TimescaleDB : Groupé par tenant pour isolation RLS stricte
    const eventsByTenant = new Map<string, CanonicalTelemetryEvent[]>();
    for (const evt of events) {
      const group = eventsByTenant.get(evt.tenantId);
      if (group) {
        group.push(evt);
      } else {
        eventsByTenant.set(evt.tenantId, [evt]);
      }
    }

    const client = await this.getPgPool().connect();
    let insertedCount = 0;

    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE df_tenant_role');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'false']);

      for (const [tenantId, tenantEvents] of eventsByTenant.entries()) {
        await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);

        const times: string[] = [];
        const tenantIds: string[] = [];
        const vehicleIds: string[] = [];
        const sourceProviders: string[] = [];
        const latitudes: number[] = [];
        const longitudes: number[] = [];
        const altitudes: (number | null)[] = [];
        const speeds: number[] = [];
        const headings: (number | null)[] = [];
        const ignitions: boolean[] = [];
        const engineStates: string[] = [];
        const odometers: (number | null)[] = [];
        const engineHours: (number | null)[] = [];
        const rpms: (number | null)[] = [];
        const loads: (number | null)[] = [];
        const coolants: (number | null)[] = [];
        const ambients: (number | null)[] = [];
        const batteries: (number | null)[] = [];
        const fuelLevels: (number | null)[] = [];
        const fuelsUsed: (number | null)[] = [];
        const defLevels: (number | null)[] = [];
        const oilPressures: (number | null)[] = [];
        const fuelRates: (number | null)[] = [];
        const retarders: (number | null)[] = [];
        const ptos: boolean[] = [];
        const harshEvents: (string | null)[] = [];
        const dtcCodesJson: string[] = [];
        const extraSensorsJson: string[] = [];

        for (let i = 0; i < tenantEvents.length; i++) {
          const e = tenantEvents[i];
          times.push(e.time);
          tenantIds.push(e.tenantId);
          vehicleIds.push(e.vehicleId);
          sourceProviders.push(e.sourceProvider);
          latitudes.push(e.latitude);
          longitudes.push(e.longitude);
          altitudes.push(e.altitudeM ?? null);
          speeds.push(e.speedKmh);
          headings.push(e.headingDeg ?? null);
          ignitions.push(e.ignitionOn);
          engineStates.push(e.engineState);
          odometers.push(e.odometerKm ?? null);
          engineHours.push(e.engineHoursSec ?? null);
          rpms.push(e.engineRpm ?? null);
          loads.push(e.engineLoadPct ?? null);
          coolants.push(e.coolantTempC ?? null);
          ambients.push(e.ambientTempC ?? null);
          batteries.push(e.batteryMv ?? null);
          fuelLevels.push(e.fuelLevelPct ?? null);
          fuelsUsed.push(e.fuelUsedTotalL ?? null);
          defLevels.push(e.defLevelPct ?? null);
          oilPressures.push(e.oilPressureKpa ?? null);
          fuelRates.push(e.fuelRateLPerHour ?? null);
          retarders.push(e.retarderTorquePct ?? null);
          ptos.push(e.ptoEngaged ?? false);
          harshEvents.push(e.harshEvent ?? null);
          dtcCodesJson.push(JSON.stringify(e.dtcCodes || []));
          extraSensorsJson.push(JSON.stringify(e.extraIotSensors || {}));
        }

        const bulkInsertSql = `
          INSERT INTO telemetry_events (
            time, tenant_id, vehicle_id, source_provider,
            latitude, longitude, altitude_m, speed_kmh, heading_deg,
            ignition_on, engine_state, odometer_km, engine_hours_s,
            engine_rpm, engine_load_pct, coolant_temp_c, ambient_temp_c,
            battery_mv, fuel_level_pct, fuel_used_total_l, def_level_pct,
            oil_pressure_kpa, fuel_rate_l_h, retarder_torque_pct,
            pto_engaged, harsh_event, dtc_codes, extra_iot_sensors
          )
          SELECT * FROM UNNEST(
            $1::timestamptz[],
            $2::uuid[],
            $3::uuid[],
            $4::varchar[],
            $5::float8[],
            $6::float8[],
            $7::numeric[],
            $8::numeric[],
            $9::numeric[],
            $10::boolean[],
            $11::varchar[],
            $12::numeric[],
            $13::bigint[],
            $14::int[],
            $15::int[],
            $16::int[],
            $17::int[],
            $18::int[],
            $19::numeric[],
            $20::numeric[],
            $21::numeric[],
            $22::numeric[],
            $23::numeric[],
            $24::int[],
            $25::boolean[],
            $26::varchar[],
            $27::jsonb[],
            $28::jsonb[]
          )
          ON CONFLICT (time, tenant_id, vehicle_id) DO NOTHING;
        `;

        const insertRes = await client.query(bulkInsertSql, [
          times,
          tenantIds,
          vehicleIds,
          sourceProviders,
          latitudes,
          longitudes,
          altitudes,
          speeds,
          headings,
          ignitions,
          engineStates,
          odometers,
          engineHours,
          rpms,
          loads,
          coolants,
          ambients,
          batteries,
          fuelLevels,
          fuelsUsed,
          defLevels,
          oilPressures,
          fuelRates,
          retarders,
          ptos,
          harshEvents,
          dtcCodesJson,
          extraSensorsJson,
        ]);

        insertedCount += insertRes.rowCount || tenantEvents.length;

        // 2b. Synchronisation vers le modèle opérationnel live (telematics_positions, telematics_devices, assets)
        const distinctAssetIds = Array.from(new Set(tenantEvents.map((e) => e.vehicleId)));
        const bindingLookup = await client.query(
          `SELECT b.asset_id::text AS "assetId", d.id::text AS "deviceId"
           FROM asset_device_bindings b
           INNER JOIN telematics_devices d
             ON d.id = b.device_id
            AND d.tenant_id = b.tenant_id
           WHERE b.tenant_id = $1
             AND b.is_active = TRUE
             AND b.asset_id = ANY($2::uuid[]);`,
          [tenantId, distinctAssetIds],
        );

        const assetToDeviceMap = new Map<string, string>();
        for (const row of bindingLookup.rows as Array<{ assetId: string; deviceId: string }>) {
          assetToDeviceMap.set(row.assetId, row.deviceId);
        }

        const posIds: string[] = [];
        const posDeviceIds: string[] = [];
        const posAssetIds: string[] = [];
        const posLats: number[] = [];
        const posLons: number[] = [];
        const posSpeeds: number[] = [];
        const posAlts: (number | null)[] = [];
        const posCourses: (number | null)[] = [];
        const posIgnitions: boolean[] = [];
        const posOdos: (number | null)[] = [];
        const posHours: (number | null)[] = [];
        const posRecordedAt: string[] = [];
        const posAttributes: string[] = [];

        const deviceLatestUpdate = new Map<string, string>();
        const assetUpdates = new Map<
          string,
          { maxOdo: number; maxHours: number; hasCan: boolean }
        >();

        for (const e of tenantEvents) {
          const boundDeviceId = assetToDeviceMap.get(e.vehicleId);
          if (boundDeviceId) {
            const rawPosKey = `${e.sourceProvider}:${e.deviceImei}:${e.time}`;
            const deterministicPosId =
              rawPosKey.length <= 100
                ? rawPosKey
                : `${e.sourceProvider}:${crypto.createHash('sha256').update(rawPosKey).digest('hex').slice(0, 48)}`;

            posIds.push(deterministicPosId);
            posDeviceIds.push(boundDeviceId);
            posAssetIds.push(e.vehicleId);
            posLats.push(e.latitude);
            posLons.push(e.longitude);
            posSpeeds.push(e.speedKmh);
            posAlts.push(e.altitudeM ?? null);
            posCourses.push(e.headingDeg ?? null);
            posIgnitions.push(e.ignitionOn);
            posOdos.push(e.odometerKm ?? null);
            posHours.push(
              e.engineHoursSec !== null && e.engineHoursSec !== undefined
                ? Number((e.engineHoursSec / 3600.0).toFixed(2))
                : null,
            );
            posRecordedAt.push(e.time);
            posAttributes.push(
              JSON.stringify({
                sourceProvider: e.sourceProvider,
                engineState: e.engineState,
                engineRpm: e.engineRpm,
                engineLoadPct: e.engineLoadPct,
                coolantTempC: e.coolantTempC,
                ambientTempC: e.ambientTempC,
                batteryVoltageV:
                  e.batteryMv !== null && e.batteryMv !== undefined
                    ? Number((e.batteryMv / 1000.0).toFixed(2))
                    : null,
                fuelLevelPct: e.fuelLevelPct,
                fuelRateLPerHour: e.fuelRateLPerHour,
                oilPressureKpa: e.oilPressureKpa,
                defLevelPct: e.defLevelPct,
                ptoEngaged: e.ptoEngaged,
                harshEvent: e.harshEvent,
                dtcCodes: e.dtcCodes,
                ...(e.extraIotSensors || {}),
              }),
            );

            const prevDevTime = deviceLatestUpdate.get(boundDeviceId);
            if (!prevDevTime || new Date(e.time).getTime() > new Date(prevDevTime).getTime()) {
              deviceLatestUpdate.set(boundDeviceId, e.time);
            }

            const hasCan =
              e.engineRpm !== null ||
              e.coolantTempC !== null ||
              e.fuelLevelPct !== null ||
              e.oilPressureKpa !== null;
            const odo = e.odometerKm ?? 0;
            const hours = e.engineHoursSec ? Number((e.engineHoursSec / 3600.0).toFixed(2)) : 0;
            const curAsset = assetUpdates.get(e.vehicleId);
            if (!curAsset) {
              assetUpdates.set(e.vehicleId, { maxOdo: odo, maxHours: hours, hasCan });
            } else {
              curAsset.maxOdo = Math.max(curAsset.maxOdo, odo);
              curAsset.maxHours = Math.max(curAsset.maxHours, hours);
              curAsset.hasCan = curAsset.hasCan || hasCan;
            }
          }
        }

        if (posIds.length > 0) {
          await client.query(
            `INSERT INTO telematics_positions (
               tenant_id, traccar_position_id, device_id, asset_id,
               latitude, longitude, speed, altitude, course,
               ignition, odometer_km, engine_hours, recorded_at, attributes
             )
             SELECT
               $1::uuid, b.pos_id, b.dev_id, b.asset_id,
               b.lat, b.lon, b.spd, b.alt, b.course,
               b.ign, b.odo, b.hrs, b.rec_at, b.attrs
             FROM UNNEST(
               $2::varchar[], $3::uuid[], $4::uuid[],
               $5::numeric[], $6::numeric[], $7::numeric[], $8::numeric[], $9::numeric[],
               $10::boolean[], $11::numeric[], $12::numeric[], $13::timestamptz[], $14::jsonb[]
             ) AS b(pos_id, dev_id, asset_id, lat, lon, spd, alt, course, ign, odo, hrs, rec_at, attrs)
             ON CONFLICT (tenant_id, traccar_position_id) DO NOTHING;`,
            [
              tenantId,
              posIds,
              posDeviceIds,
              posAssetIds,
              posLats,
              posLons,
              posSpeeds,
              posAlts,
              posCourses,
              posIgnitions,
              posOdos,
              posHours,
              posRecordedAt,
              posAttributes,
            ],
          );
        }

        if (deviceLatestUpdate.size > 0) {
          const devIds = Array.from(deviceLatestUpdate.keys());
          const devTimes = devIds.map((id) => deviceLatestUpdate.get(id)!);
          await client.query(
            `UPDATE telematics_devices AS d
             SET
               status = 'ONLINE',
               last_update = GREATEST(COALESCE(d.last_update, '1970-01-01'::timestamptz), b.rec_at)
             FROM (
               SELECT UNNEST($1::uuid[]) AS id, UNNEST($2::timestamptz[]) AS rec_at
             ) AS b
             WHERE d.id = b.id AND d.tenant_id = $3;`,
            [devIds, devTimes, tenantId],
          );
        }

        if (assetUpdates.size > 0) {
          const aIds: string[] = [];
          const aOdos: number[] = [];
          const aHours: number[] = [];
          const aHasCan: boolean[] = [];
          assetUpdates.forEach((v, id) => {
            aIds.push(id);
            aOdos.push(v.maxOdo);
            aHours.push(v.maxHours);
            aHasCan.push(v.hasCan);
          });

          await client.query(
            `UPDATE assets AS a
             SET
               current_meter_value = CASE
                 WHEN a.primary_meter_type = 'ENGINE_HOURS'
                   THEN GREATEST(a.current_meter_value, b.hours)
                 ELSE GREATEST(a.current_meter_value, b.odo)
               END,
               telemetry_tier = CASE
                 WHEN b.has_can THEN 'MODE_2_CAN_J1939'::df_telemetry_tier
                 WHEN a.telemetry_tier = 'MODE_0_DECLARATIVE'::df_telemetry_tier
                   THEN 'MODE_1_GNSS'::df_telemetry_tier
                 ELSE a.telemetry_tier
               END,
               updated_at = NOW()
             FROM (
               SELECT
                 UNNEST($1::uuid[]) AS id,
                 UNNEST($2::numeric[]) AS odo,
                 UNNEST($3::numeric[]) AS hours,
                 UNNEST($4::boolean[]) AS has_can
             ) AS b
             WHERE a.id = b.id AND a.tenant_id = $5;`,
            [aIds, aOdos, aHours, aHasCan, tenantId],
          );
        }

        // 2c. Compatibilité avec la table historique vehicles (si des véhicules y existent)
        const vehicleUpdates = new Map<string, { maxOdo: number; maxHours: number }>();
        for (const e of tenantEvents) {
          const odo = e.odometerKm ?? 0;
          const hours = e.engineHoursSec ? e.engineHoursSec / 3600.0 : 0;
          const current = vehicleUpdates.get(e.vehicleId);
          if (!current) {
            vehicleUpdates.set(e.vehicleId, { maxOdo: odo, maxHours: hours });
          } else {
            current.maxOdo = Math.max(current.maxOdo, odo);
            current.maxHours = Math.max(current.maxHours, hours);
          }
        }

        if (vehicleUpdates.size > 0) {
          const updVehIds: string[] = [];
          const updOdos: number[] = [];
          const updHours: number[] = [];

          vehicleUpdates.forEach((v, vId) => {
            updVehIds.push(vId);
            updOdos.push(v.maxOdo);
            updHours.push(Number(v.maxHours.toFixed(2)));
          });

          await client.query(
            `UPDATE vehicles AS v
             SET
               current_odometer_km = GREATEST(v.current_odometer_km, b.odo),
               current_engine_hours = GREATEST(v.current_engine_hours, b.hours),
               updated_at = NOW()
             FROM (
               SELECT
                 UNNEST($1::uuid[]) AS id,
                 UNNEST($2::numeric[]) AS odo,
                 UNNEST($3::numeric[]) AS hours
             ) AS b
             WHERE v.id = b.id AND v.tenant_id = $4;`,
            [updVehIds, updOdos, updHours, tenantId],
          );
        }
      }

      await client.query('COMMIT');
    } catch (err: unknown) {
      await client.query('ROLLBACK');
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Erreur transaction Bulk UNNEST TimescaleDB: ${msg}`);
      throw err;
    } finally {
      client.release();
    }

    // 3. Évaluation J1939 Stateful (T04), CUSUM continu (T01) & Consignation Evidence post-commit
    if (this.j1939Engine || this.cusumClerk || this.evidenceService) {
      const idleThresholdByTenant = new Map<string, number>();

      for (const evt of events) {
        if (this.j1939Engine && evt.engineRpm !== null && evt.engineRpm !== undefined) {
          let maxIdleDurationSec = idleThresholdByTenant.get(evt.tenantId);
          if (maxIdleDurationSec === undefined) {
            const idleParams = this.engineRules
              ? await this.engineRules.getIdleWasteParams(evt.tenantId).catch(() => null)
              : null;
            maxIdleDurationSec = (idleParams?.idleMaxAllowedMinutes ?? 20) * 60;
            idleThresholdByTenant.set(evt.tenantId, maxIdleDurationSec);
          }

          await this.j1939Engine
            .processAndPersistIdlePacket(
              evt.tenantId,
              {
                assetId: evt.vehicleId,
                deviceTimestampMs: new Date(evt.time).getTime(),
                speedKmh: evt.speedKmh,
                engineRpm: evt.engineRpm,
                ptoEngaged: Boolean(evt.ptoEngaged),
                coolantTempC: evt.coolantTempC ?? undefined,
              },
              maxIdleDurationSec,
            )
            .catch((e) =>
              this.logger.warn(
                `Échec mise à jour machine à états J1939 (${evt.vehicleId}): ${e instanceof Error ? e.message : String(e)}`,
              ),
            );
        }

        if (this.cusumClerk && evt.fuelLevelPct !== null && evt.fuelLevelPct !== undefined) {
          await this.cusumClerk
            .evaluateTelemetryFuelFrame(evt.tenantId, {
              eventId: `TELEM-${evt.sourceProvider}-${evt.vehicleId}-${evt.time}`,
              vehicleId: evt.vehicleId,
              time: evt.time,
              latitude: evt.latitude,
              longitude: evt.longitude,
              speedKmh: evt.speedKmh,
              engineRpm: evt.engineRpm,
              ignitionOn: evt.ignitionOn,
              fuelLevelPct: evt.fuelLevelPct,
              fuelUsedTotalL: evt.fuelUsedTotalL,
            })
            .catch((e) =>
              this.logger.warn(
                `Échec évaluation CUSUM continu (${evt.vehicleId}): ${e instanceof Error ? e.message : String(e)}`,
              ),
            );
        }

        if (this.evidenceService) {
          const hasCan =
            evt.engineRpm !== null || evt.coolantTempC !== null || evt.fuelLevelPct !== null;
          await this.evidenceService
            .recordEvidence({
              tenantId: evt.tenantId,
              sourceType: 'TELEMETRY_EVENT',
              sourceRecordId: `${evt.sourceProvider}:${evt.vehicleId}:${evt.time}`,
              assetId: evt.vehicleId,
              evidenceType: hasCan ? 'CAN_J1939_FRAME' : 'GNSS_POSITION_FRAME',
              evidenceLevel: hasCan
                ? EvidenceLevel.P2_DETERMINISTIC_PROOF
                : EvidenceLevel.P3_FIELD_DOCUMENT,
              originalValue: {
                speedKmh: evt.speedKmh,
                odometerKm: evt.odometerKm,
                engineRpm: evt.engineRpm,
                fuelLevelPct: evt.fuelLevelPct,
                coolantTempC: evt.coolantTempC,
              },
              unit: hasCan ? 'CAN_TELEMETRY' : 'KM_H',
              observedAt: evt.time,
              validationStatus: 'VALIDATED',
              qualityStatus: 'HIGH',
              provenance: evt.sourceProvider,
            })
            .catch(() => null);
        }
      }
    }

    const durationMs = Date.now() - startTime;
    this.logger.debug(
      `Micro-Batch exécuté : ${events.length} trames absorbées en ${durationMs}ms (débit: ${(
        (events.length / Math.max(1, durationMs)) *
        1000
      ).toFixed(0)} msg/s).`,
    );

    return {
      totalReceived: events.length,
      insertedCount,
      durationMs,
      hotPathUpdated: true,
    };
  }
}
