import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../../database/database.service';
import { TelemetryStorageService } from '../../fleet-intelligence/services/telemetry-storage.service';
import { encryptGatewaySecret } from '../../common/secret-crypto.util';
import {
  PlatformTelematicsGateway,
  TelematicsIngestionDiagnostics,
  UpdatePlatformTelematicsGatewayDto,
} from '@docteurflotte/contracts';

interface GatewayDbRow {
  id: string;
  name: string;
  provider_type: string;
  endpoint_url: string;
  api_port: number | string;
  protocol_ports: string;
  health_status: 'HEALTHY' | 'DEGRADED' | 'DOWN';
  is_active_gateway: boolean;
  ingestion_enabled?: boolean;
  webhook_path?: string | null;
  webhook_token_hash?: string | null;
  webhook_token_hint?: string | null;
  can_decoding_enabled?: boolean;
  ingestion_mode?: 'GPS_ONLY' | 'GPS_AND_CAN' | 'CAN_PASSIVE';
  supported_vehicle_profiles?: string[] | string;
  notes?: string | null;
  rest_sync_enabled?: boolean;
  rest_api_token_enc?: string | null;
  rest_api_token_hint?: string | null;
  rest_api_username?: string | null;
  flespi_default_device_type_id?: number | string | null;
  flespi_channel_id?: number | string | null;
  flespi_stream_id?: number | string | null;
  last_sync_at?: string | null;
  last_sync_status?: string | null;
  last_sync_summary?: string | null;
  max_packets_per_sec: number | string;
  current_latency_ms: number | string;
  last_heartbeat_at: string;
  created_at: string;
  updated_at: string;
}

@Injectable()
export class AdminGatewaysService {
  private readonly logger = new Logger(AdminGatewaysService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    @Optional() private readonly telemetryStorage?: TelemetryStorageService,
  ) {}

  private hasEnvSecret(providerType: string): boolean {
    if (providerType === 'FLESPI_FAILOVER') {
      return Boolean(process.env.FLESPI_WEBHOOK_TOKEN?.trim());
    }
    if (providerType === 'TRACCAR_SELF_HOSTED') {
      return Boolean(process.env.TRACCAR_WEBHOOK_SECRET?.trim());
    }
    return false;
  }

  private hasEnvRestSecret(providerType: string): boolean {
    if (providerType === 'FLESPI_FAILOVER') {
      return Boolean(process.env.FLESPI_REST_TOKEN?.trim());
    }
    if (providerType === 'TRACCAR_SELF_HOSTED') {
      return Boolean(
        process.env.TRACCAR_API_TOKEN?.trim() ||
          (process.env.TRACCAR_USERNAME?.trim() && process.env.TRACCAR_PASSWORD?.trim()),
      );
    }
    return false;
  }

  private mapGatewayRow(
    row: GatewayDbRow,
    generatedToken?: string,
  ): PlatformTelematicsGateway {
    const hasDbHash = Boolean(row.webhook_token_hash);
    const hasEnv = this.hasEnvSecret(row.provider_type);
    const tokenSource: 'DATABASE' | 'ENV' | 'NONE' = hasDbHash
      ? 'DATABASE'
      : hasEnv
        ? 'ENV'
        : 'NONE';

    const hasDbRestToken = Boolean(row.rest_api_token_enc);
    const hasEnvRest = this.hasEnvRestSecret(row.provider_type);
    const restTokenSource: 'DATABASE' | 'ENV' | 'NONE' = hasDbRestToken
      ? 'DATABASE'
      : hasEnvRest
        ? 'ENV'
        : 'NONE';

    let profiles: string[] = [];
    if (Array.isArray(row.supported_vehicle_profiles)) {
      profiles = row.supported_vehicle_profiles;
    } else if (typeof row.supported_vehicle_profiles === 'string') {
      try {
        const parsed = JSON.parse(row.supported_vehicle_profiles);
        if (Array.isArray(parsed)) profiles = parsed.map(String);
      } catch {
        profiles = [];
      }
    }

    return {
      id: row.id,
      name: row.name,
      provider_type: row.provider_type,
      endpoint_url: row.endpoint_url,
      api_port: Number(row.api_port),
      protocol_ports: row.protocol_ports,
      health_status: row.health_status,
      is_active_gateway: Boolean(row.is_active_gateway),
      ingestion_enabled: row.ingestion_enabled !== undefined ? Boolean(row.ingestion_enabled) : true,
      webhook_path:
        row.webhook_path ||
        (row.provider_type === 'FLESPI_FAILOVER'
          ? '/api/v1/ingest/webhooks/flespi'
          : '/api/v1/ingest/webhooks/traccar'),
      webhook_token_configured: tokenSource !== 'NONE',
      webhook_token_source: tokenSource,
      webhook_token_hint:
        row.webhook_token_hint || (hasEnv ? 'Variable .env active' : null),
      can_decoding_enabled:
        row.can_decoding_enabled !== undefined ? Boolean(row.can_decoding_enabled) : true,
      ingestion_mode: row.ingestion_mode || 'GPS_AND_CAN',
      supported_vehicle_profiles: profiles,
      notes: row.notes ?? null,
      rest_sync_enabled: Boolean(row.rest_sync_enabled),
      rest_api_token_configured: restTokenSource !== 'NONE',
      rest_api_token_source: restTokenSource,
      rest_api_token_hint:
        row.rest_api_token_hint || (hasEnvRest ? 'Variable .env active' : null),
      rest_api_username: row.rest_api_username ?? null,
      flespi_default_device_type_id:
        row.flespi_default_device_type_id != null
          ? Number(row.flespi_default_device_type_id)
          : null,
      flespi_channel_id:
        row.flespi_channel_id != null ? Number(row.flespi_channel_id) : null,
      flespi_stream_id:
        row.flespi_stream_id != null ? Number(row.flespi_stream_id) : null,
      last_sync_at: row.last_sync_at ?? null,
      last_sync_status: row.last_sync_status ?? null,
      last_sync_summary: row.last_sync_summary ?? null,
      ...(generatedToken ? { generated_webhook_token: generatedToken } : {}),
      max_packets_per_sec: Number(row.max_packets_per_sec),
      current_latency_ms: Number(row.current_latency_ms),
      last_heartbeat_at: row.last_heartbeat_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async getGateways(): Promise<PlatformTelematicsGateway[]> {
    const pool = this.databaseService.getPool();
    if (!pool) throw new Error('Database unavailable');

    const res = await pool.query<GatewayDbRow>(`
      SELECT *
      FROM platform_telematics_gateways
      ORDER BY is_active_gateway DESC, name ASC
    `);

    return res.rows.map((r) => this.mapGatewayRow(r));
  }

  async getGatewayDiagnostics(): Promise<TelematicsIngestionDiagnostics> {
    const pool = this.databaseService.getPool();
    if (!pool) throw new Error('Database unavailable');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);

      const [eventsRes, devicesRes, bindingsRes, latestRes] = await Promise.all([
        client.query(`
          SELECT
            COUNT(*)::int AS total_24h,
            COUNT(*) FILTER (WHERE source_provider = 'TRACCAR')::int AS traccar_24h,
            COUNT(*) FILTER (WHERE source_provider = 'FLESPI')::int AS flespi_24h,
            COUNT(*) FILTER (
              WHERE engine_rpm IS NOT NULL
                 OR coolant_temp_c IS NOT NULL
                 OR fuel_level_pct IS NOT NULL
                 OR oil_pressure_kpa IS NOT NULL
                 OR (extra_iot_sensors IS NOT NULL AND extra_iot_sensors <> '{}'::jsonb)
            )::int AS can_24h
          FROM telemetry_events
          WHERE time >= NOW() - INTERVAL '24 hours'
        `).catch(() => ({ rows: [{ total_24h: 0, traccar_24h: 0, flespi_24h: 0, can_24h: 0 }] })),
        client.query(`SELECT COUNT(*)::int AS cnt FROM telematics_devices`).catch(() => ({ rows: [{ cnt: 0 }] })),
        client.query(`SELECT COUNT(*)::int AS cnt FROM asset_device_bindings WHERE is_active = TRUE`).catch(() => ({ rows: [{ cnt: 0 }] })),
        client.query(`
          SELECT time, source_provider
          FROM telemetry_events
          ORDER BY time DESC
          LIMIT 1
        `).catch(() => ({ rows: [] })),
      ]);

      await client.query('COMMIT');

      const ev = eventsRes.rows[0] || {};
      const last = latestRes.rows[0] || null;
      return {
        totalEvents24h: Number(ev.total_24h || 0),
        traccarEvents24h: Number(ev.traccar_24h || 0),
        flespiEvents24h: Number(ev.flespi_24h || 0),
        canEnrichedEvents24h: Number(ev.can_24h || 0),
        activeDevicesCount: Number(devicesRes.rows[0]?.cnt || 0),
        boundAssetsCount: Number(bindingsRes.rows[0]?.cnt || 0),
        lastEventAt: last?.time ? new Date(last.time).toISOString() : null,
        lastSourceProvider: last?.source_provider || null,
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => null);
      throw err;
    } finally {
      client.release();
    }
  }

  async updateGateway(
    id: string,
    dto: UpdatePlatformTelematicsGatewayDto,
    actorEmail: string,
  ): Promise<PlatformTelematicsGateway> {
    const pool = this.databaseService.getPool();
    if (!pool) throw new Error('Database unavailable');

    let nextTokenHash: string | null | undefined = undefined;
    let nextTokenHint: string | null | undefined = undefined;
    let generatedToken: string | undefined = undefined;
    let tokenAction: 'KEEP' | 'SET' | 'CLEAR' = 'KEEP';

    if (dto.generate_webhook_token) {
      generatedToken = `df_${crypto.randomBytes(24).toString('hex')}`;
      nextTokenHash = crypto.createHash('sha256').update(generatedToken).digest('hex');
      nextTokenHint = `****${generatedToken.slice(-4)}`;
      tokenAction = 'SET';
    } else if (typeof dto.webhook_token === 'string' && dto.webhook_token.trim().length > 0) {
      const cleanToken = dto.webhook_token.replace(/^(FlespiToken|Bearer)\s+/i, '').trim();
      if (cleanToken.length < 12) {
        throw new BadRequestException(
          'Le jeton webhook doit contenir au moins 12 caractères pour garantir la sécurité.',
        );
      }
      nextTokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
      nextTokenHint = `****${cleanToken.slice(-4)}`;
      tokenAction = 'SET';
    } else if (dto.clear_webhook_token) {
      nextTokenHash = null;
      nextTokenHint = null;
      tokenAction = 'CLEAR';
    }

    let nextRestTokenEnc: string | null | undefined = undefined;
    let nextRestTokenHint: string | null | undefined = undefined;
    let restTokenAction: 'KEEP' | 'SET' | 'CLEAR' = 'KEEP';

    if (typeof dto.rest_api_token === 'string' && dto.rest_api_token.trim().length > 0) {
      const cleanRestToken = dto.rest_api_token.replace(/^(FlespiToken|Bearer)\s+/i, '').trim();
      if (cleanRestToken.length < 6) {
        throw new BadRequestException(
          'Le jeton/mot de passe API REST doit contenir au moins 6 caractères.',
        );
      }
      nextRestTokenEnc = encryptGatewaySecret(cleanRestToken);
      nextRestTokenHint = `****${cleanRestToken.slice(-4)}`;
      restTokenAction = 'SET';
    } else if (dto.clear_rest_api_token) {
      nextRestTokenEnc = null;
      nextRestTokenHint = null;
      restTokenAction = 'CLEAR';
    }

    const profilesJson = Array.isArray(dto.supported_vehicle_profiles)
      ? JSON.stringify(dto.supported_vehicle_profiles)
      : null;

    const apiPort =
      dto.api_port !== undefined && dto.api_port !== null
        ? Math.max(1, Math.min(65535, Number(dto.api_port)))
        : null;

    const res = await pool.query<GatewayDbRow>(
      `UPDATE platform_telematics_gateways
       SET name = COALESCE($1, name),
           endpoint_url = COALESCE($2, endpoint_url),
           api_port = COALESCE($3, api_port),
           protocol_ports = COALESCE($4, protocol_ports),
           health_status = COALESCE($5, health_status),
           is_active_gateway = COALESCE($6, is_active_gateway),
           ingestion_enabled = COALESCE($7, ingestion_enabled),
           can_decoding_enabled = COALESCE($8, can_decoding_enabled),
           ingestion_mode = COALESCE($9, ingestion_mode),
           supported_vehicle_profiles = COALESCE($10::jsonb, supported_vehicle_profiles),
           notes = COALESCE($11, notes),
           webhook_token_hash = CASE
             WHEN $12 = 'SET' THEN $13
             WHEN $12 = 'CLEAR' THEN NULL
             ELSE webhook_token_hash
           END,
           webhook_token_hint = CASE
             WHEN $12 = 'SET' THEN $14
             WHEN $12 = 'CLEAR' THEN NULL
             ELSE webhook_token_hint
           END,
           rest_sync_enabled = COALESCE($15, rest_sync_enabled),
           rest_api_token_enc = CASE
             WHEN $16 = 'SET' THEN $17
             WHEN $16 = 'CLEAR' THEN NULL
             ELSE rest_api_token_enc
           END,
           rest_api_token_hint = CASE
             WHEN $16 = 'SET' THEN $18
             WHEN $16 = 'CLEAR' THEN NULL
             ELSE rest_api_token_hint
           END,
           rest_api_username = CASE
             WHEN $19::text IS NOT NULL THEN NULLIF($19::text, '')
             ELSE rest_api_username
           END,
           flespi_default_device_type_id = COALESCE($20, flespi_default_device_type_id),
           flespi_channel_id = COALESCE($21, flespi_channel_id),
           flespi_stream_id = COALESCE($22, flespi_stream_id),
           last_heartbeat_at = NOW(),
           updated_at = NOW()
       WHERE id = $23
       RETURNING *`,
      [
        dto.name ?? null,
        dto.endpoint_url?.trim() ?? null,
        apiPort,
        dto.protocol_ports ?? null,
        dto.health_status ?? null,
        dto.is_active_gateway ?? null,
        dto.ingestion_enabled ?? null,
        dto.can_decoding_enabled ?? null,
        dto.ingestion_mode ?? null,
        profilesJson,
        dto.notes ?? null,
        tokenAction,
        nextTokenHash ?? null,
        nextTokenHint ?? null,
        dto.rest_sync_enabled ?? null,
        restTokenAction,
        nextRestTokenEnc ?? null,
        nextRestTokenHint ?? null,
        dto.rest_api_username !== undefined ? (dto.rest_api_username ?? '') : null,
        dto.flespi_default_device_type_id ?? null,
        dto.flespi_channel_id ?? null,
        dto.flespi_stream_id ?? null,
        id,
      ],
    );

    if (res.rowCount === 0) {
      throw new NotFoundException(`Passerelle télématique ${id} introuvable.`);
    }

    const updated = this.mapGatewayRow(res.rows[0], generatedToken);

    // Piste d'audit sécurisée (aucun jeton en clair journalisé)
    const auditSafeState = {
      ...updated,
      generated_webhook_token: generatedToken ? '[REDACTED_ONE_TIME_SECRET]' : undefined,
      rest_api_token_action: restTokenAction,
    };
    await pool.query(
      `INSERT INTO platform_audit_logs (actor_email, action, target_entity, target_id, after_state, notes)
       VALUES ($1, 'UPDATE_GATEWAY', 'platform_telematics_gateways', $2, $3, $4)`,
      [
        actorEmail,
        id,
        JSON.stringify(auditSafeState),
        `Mise à jour de la passerelle ${updated.name} (tokenAction=${tokenAction}, restTokenAction=${restTokenAction})`,
      ],
    );

    await this.telemetryStorage?.invalidateGatewayConfigCache?.(updated.provider_type);
    return updated;
  }
}
