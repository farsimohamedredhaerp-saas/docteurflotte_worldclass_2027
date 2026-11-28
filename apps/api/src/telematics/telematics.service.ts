import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { TraccarAdapterService } from './traccar-adapter.service';
import { GatewaySyncService } from './gateway-sync.service';
import { DigitalTwinService } from '../digital-twin/digital-twin.service';
import { TelemetryStorageService } from '../fleet-intelligence/services/telemetry-storage.service';
import {
  AssetStatus,
  BindingApprovalStatus,
  DeviceStatus,
  FleetLiveAsset,
  IngestPositionDto,
  MeterType,
  RegisterDeviceDto,
  TelematicsDevice,
  TelematicsSyncReport,
  AssetDeviceBinding,
  CanonicalPosition,
  TraccarGatewayHealth,
  WorkOrderPriority,
  WorkOrderStatus,
  TelemetryFrame,
} from '@docteurflotte/contracts';

interface TelematicsDeviceDatabaseRow {
  id: string;
  tenant_id: string;
  unique_id: string;
  hardware_imei?: string | null;
  name: string;
  model?: string;
  status: DeviceStatus;
  traccar_id?: number;
  last_update?: string;
  assigned_by_email?: string | null;
  assigned_at?: string | null;
  attributes?: Record<string, unknown>;
  created_at: string;
}

interface CanonicalPositionDatabaseRow {
  id: string;
  tenant_id: string;
  traccar_position_id?: number | string | null;
  device_id: string;
  asset_id?: string;
  latitude: number | string;
  longitude: number | string;
  speed: number | string;
  altitude?: number | string | null;
  course?: number | string | null;
  ignition?: boolean | null;
  odometer_km?: number | string | null;
  engine_hours?: number | string | null;
  recorded_at: string;
  created_at: string;
  attributes?: Record<string, unknown>;
}

@Injectable()
export class TelematicsService {
  private readonly logger = new Logger(TelematicsService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly traccarAdapter: TraccarAdapterService,
    @Optional() private readonly digitalTwinService?: DigitalTwinService,
    @Optional() private readonly telemetryStorage?: TelemetryStorageService,
    @Optional() private readonly gatewaySync?: GatewaySyncService,
  ) { }

  /**
   * Enregistrer un nouveau terminal GPS (et pousser optionnellement vers Traccar / Flespi)
   */
  async registerDevice(
    tenantId: string,
    dto: RegisterDeviceDto,
    assignedByEmail?: string,
  ): Promise<TelematicsDevice> {
    const cleanUniqueId = dto.uniqueId.trim();
    if (!cleanUniqueId) {
      throw new BadRequestException("L'identifiant unique (IMEI) du boîtier est requis.");
    }

    await this.gatewaySync?.assertImeiAvailableForTenant(tenantId, cleanUniqueId);

    const device = await this.db.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO telematics_devices (tenant_id, unique_id, name, model, traccar_id, assigned_by_email, assigned_at, attributes)
         VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
         ON CONFLICT (tenant_id, unique_id) DO UPDATE
         SET name = EXCLUDED.name, model = EXCLUDED.model, traccar_id = COALESCE(EXCLUDED.traccar_id, telematics_devices.traccar_id), assigned_by_email = COALESCE(EXCLUDED.assigned_by_email, telematics_devices.assigned_by_email)
         RETURNING *`,
        [
          tenantId,
          cleanUniqueId,
          dto.name.trim(),
          dto.model || null,
          dto.traccarId || null,
          assignedByEmail || null,
          JSON.stringify(dto.attributes || {}),
        ],
      );

      return this.mapDevice(res.rows[0]);
    });

    await this.telemetryStorage?.invalidateImeiCache(device.uniqueId);

    if (dto.syncToGateways !== false && this.gatewaySync) {
      const pushRes = await this.gatewaySync.pushDeviceToConfiguredGateways(
        tenantId,
        device,
        { flespiDeviceTypeId: dto.flespiDeviceTypeId },
      );
      if (pushRes.pushedProviders.length > 0 || pushRes.warnings.length > 0) {
        device.attributes = {
          ...(device.attributes || {}),
          gatewayPushProviders: pushRes.pushedProviders,
          ...(pushRes.warnings.length > 0 ? { gatewayPushWarnings: pushRes.warnings } : {}),
        };
      }
    }

    return device;
  }

  /**
   * Synchronise (Pull) les boîtiers déjà créés dans Traccar Self-Hosted et/ou Flespi vers le tenant.
   */
  async syncFromGateways(tenantId: string): Promise<TelematicsSyncReport> {
    if (!this.gatewaySync) {
      return {
        syncedAt: new Date().toISOString(),
        totalDevicesSynced: 0,
        providers: [],
      };
    }
    return this.gatewaySync.syncDevicesForTenant(tenantId);
  }

  /**
   * Liste des terminaux du tenant
   */
  async listDevices(tenantId: string): Promise<TelematicsDevice[]> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM telematics_devices WHERE tenant_id = $1 ORDER BY created_at DESC`,
        [tenantId],
      );
      return res.rows.map((r) => this.mapDevice(r));
    });
  }

  /**
   * Soumet une demande d'appairage boîtier GPS -> actif opérationnel (en attente validation Admin SaaS)
   */
  async bindDeviceToAsset(
    tenantId: string,
    assetId: string,
    deviceId: string,
    requestedByEmail?: string,
  ): Promise<AssetDeviceBinding> {
    const { bindingResult, uniqueId } = await this.db.withTenantContext(
      tenantId,
      async (client) => {
        // 1. Vérifier l'actif
        const assetRes = await client.query(
          `SELECT id, name, code FROM assets WHERE id = $1 AND tenant_id = $2`,
          [assetId, tenantId],
        );
        if (assetRes.rows.length === 0) {
          throw new NotFoundException(`Actif avec l'identifiant ${assetId} non trouvé.`);
        }

        // 2. Vérifier le boîtier attribué au tenant
        const deviceRes = await client.query(
          `SELECT id, name, unique_id, model FROM telematics_devices WHERE id = $1 AND tenant_id = $2`,
          [deviceId, tenantId],
        );
        if (deviceRes.rows.length === 0) {
          throw new NotFoundException(`Boîtier avec l'identifiant ${deviceId} non trouvé dans votre organisation.`);
        }

        // 3. Remplacer d'éventuelles demandes PENDING antérieures pour cet actif ou ce boîtier (sans désactiver un appairage déjà approuvé tant que l'admin n'a pas validé)
        await client.query(
          `UPDATE asset_device_bindings
           SET approval_status = 'REJECTED',
               rejection_reason = 'Remplacé par une nouvelle demande du tenant',
               is_active = FALSE,
               unbound_at = NOW()
           WHERE tenant_id = $1
             AND (asset_id = $2 OR device_id = $3)
             AND approval_status = 'PENDING_ADMIN_APPROVAL'`,
          [tenantId, assetId, deviceId],
        );

        // 4. Insérer la demande d'appairage en attente de validation Admin SaaS (is_active = FALSE)
        const insertRes = await client.query(
          `INSERT INTO asset_device_bindings
           (tenant_id, asset_id, device_id, bound_at, is_active, approval_status, requested_by_email)
           VALUES ($1, $2, $3, NOW(), FALSE, 'PENDING_ADMIN_APPROVAL', $4)
           RETURNING *`,
          [tenantId, assetId, deviceId, requestedByEmail || null],
        );

        const binding = insertRes.rows[0];
        return {
          uniqueId: deviceRes.rows[0].unique_id as string,
          bindingResult: {
            id: binding.id,
            tenantId: binding.tenant_id,
            assetId: binding.asset_id,
            deviceId: binding.device_id,
            boundAt: binding.bound_at,
            unboundAt: binding.unbound_at,
            isActive: Boolean(binding.is_active),
            approvalStatus:
              (binding.approval_status as BindingApprovalStatus) ||
              BindingApprovalStatus.PENDING_ADMIN_APPROVAL,
            requestedByEmail: binding.requested_by_email || undefined,
            createdAt: binding.created_at,
            assetName: assetRes.rows[0].name,
            assetCode: assetRes.rows[0].code,
            deviceName: deviceRes.rows[0].name,
            deviceUniqueId: deviceRes.rows[0].unique_id,
            deviceModel: deviceRes.rows[0].model || undefined,
          },
        };
      },
    );

    await this.telemetryStorage?.invalidateImeiCache(uniqueId);
    return bindingResult;
  }

  /**
   * Désappairer un boîtier ou annuler une demande en attente
   */
  async unbindDevice(tenantId: string, bindingId: string): Promise<void> {
    const uniqueId = await this.db.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE asset_device_bindings b
         SET is_active = FALSE,
             unbound_at = NOW(),
             approval_status = CASE
               WHEN b.approval_status = 'PENDING_ADMIN_APPROVAL' THEN 'REJECTED'
               ELSE b.approval_status
             END,
             rejection_reason = CASE
               WHEN b.approval_status = 'PENDING_ADMIN_APPROVAL' THEN COALESCE(b.rejection_reason, 'Annulé par le tenant')
               ELSE b.rejection_reason
             END
         FROM telematics_devices d
         WHERE b.id = $1
           AND b.tenant_id = $2
           AND (b.is_active = TRUE OR b.approval_status = 'PENDING_ADMIN_APPROVAL')
           AND d.id = b.device_id
         RETURNING d.unique_id`,
        [bindingId, tenantId],
      );
      if (res.rowCount === 0) {
        throw new NotFoundException(`Appairage ${bindingId} non trouvé ou déjà clôturé.`);
      }
      return (res.rows[0]?.unique_id as string | undefined) || null;
    });

    if (uniqueId) {
      await this.telemetryStorage?.invalidateImeiCache(uniqueId);
    }
  }

  /**
   * Lister les appairages
   */
  async listBindings(tenantId: string): Promise<AssetDeviceBinding[]> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT b.*, a.name as asset_name, a.code as asset_code, d.name as device_name, d.unique_id as device_unique_id, d.model as device_model
         FROM asset_device_bindings b
         JOIN assets a ON a.id = b.asset_id
         JOIN telematics_devices d ON d.id = b.device_id
         WHERE b.tenant_id = $1
         ORDER BY b.is_active DESC, (b.approval_status = 'PENDING_ADMIN_APPROVAL') DESC, b.bound_at DESC`,
        [tenantId],
      );

      return res.rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        assetId: r.asset_id,
        deviceId: r.device_id,
        boundAt: r.bound_at,
        unboundAt: r.unbound_at,
        isActive: Boolean(r.is_active),
        approvalStatus:
          (r.approval_status as BindingApprovalStatus) || BindingApprovalStatus.APPROVED,
        requestedByEmail: r.requested_by_email || undefined,
        reviewedByEmail: r.reviewed_by_email || undefined,
        reviewedAt: r.reviewed_at || undefined,
        rejectionReason: r.rejection_reason || undefined,
        createdAt: r.created_at,
        assetName: r.asset_name,
        assetCode: r.asset_code,
        deviceName: r.device_name,
        deviceUniqueId: r.device_unique_id,
        deviceModel: r.device_model || undefined,
      }));
    });
  }

  /**
   * Ingestion de Position Télématique Résiliente & Idempotente
   * Conforme à AGENTS.md (Section 8.3 & Skill traccar-integration)
   */
  async ingestPosition(
    tenantId: string,
    dto: IngestPositionDto,
  ): Promise<{
    duplicate: boolean;
    position: CanonicalPosition;
    assetUpdated?: {
      assetId: string;
      newMeterValue: number;
      maintenanceTriggered: boolean;
    };
    vhiUpdated?: {
      vhiScore: number;
      status: string;
      bottleneck: string;
      hardVeto: boolean;
    };
  }> {
    const txResult = await this.db.withTenantContext(tenantId, async (client) => {
      // 1. Contrôle d'Idempotence stricte (traccar_position_id déjà présent ?)
      const dupCheck = await client.query(
        `SELECT * FROM telematics_positions
         WHERE tenant_id = $1 AND traccar_position_id = $2`,
        [tenantId, dto.traccarPositionId],
      );

      if (dupCheck.rows.length > 0) {
        this.logger.debug(`Idempotence: position ${dto.traccarPositionId} déjà ingérée. Ignorée sans doublon.`);
        return {
          duplicate: true,
          assetId: null as string | null,
          position: this.mapPosition(dupCheck.rows[0]),
          assetUpdated: undefined,
        };
      }

      // 2. Rechercher le boîtier strictement attribué au tenant (zéro création implicite, AGENTS.md §7.10)
      const deviceRes = await client.query(
        `SELECT id, name FROM telematics_devices WHERE tenant_id = $1 AND unique_id = $2`,
        [tenantId, dto.uniqueId],
      );

      if (deviceRes.rows.length === 0) {
        throw new ForbiddenException(
          `Boîtier ${dto.uniqueId} non attribué à votre organisation par l'administrateur SaaS.`,
        );
      }

      const deviceId: string = deviceRes.rows[0].id;
      await client.query(
        `UPDATE telematics_devices
         SET status = $1, last_update = $2
         WHERE id = $3 AND tenant_id = $4`,
        [DeviceStatus.ONLINE, dto.recordedAt, deviceId, tenantId],
      );

      // 3. Déterminer si ce terminal possède un appairage actif ET validé par l'admin SaaS
      const bindingRes = await client.query(
        `SELECT asset_id FROM asset_device_bindings
         WHERE tenant_id = $1 AND device_id = $2 AND is_active = TRUE AND approval_status = 'APPROVED'`,
        [tenantId, deviceId],
      );

      const assetId: string | null = bindingRes.rows.length > 0 ? bindingRes.rows[0].asset_id : null;

      // 4. Insérer la position canonique dans telematics_positions
      const insertPos = await client.query(
        `INSERT INTO telematics_positions
         (tenant_id, traccar_position_id, device_id, asset_id, latitude, longitude, speed, altitude, course, ignition, odometer_km, engine_hours, recorded_at, attributes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          tenantId,
          dto.traccarPositionId,
          deviceId,
          assetId,
          dto.latitude,
          dto.longitude,
          dto.speed,
          dto.altitude || null,
          dto.course || null,
          dto.ignition,
          dto.odometerKm || null,
          dto.engineHours || null,
          dto.recordedAt,
          JSON.stringify(dto.attributes || {}),
        ],
      );

      const savedPosition = this.mapPosition(insertPos.rows[0]);

      // 5. Mise à jour de l'actif et déclenchement préventif si appairé
      let assetUpdateResult = undefined;
      if (assetId && (dto.odometerKm !== undefined || dto.engineHours !== undefined)) {
        const assetRes = await client.query(
          `SELECT id, name, code, primary_meter_type, current_meter_value, next_maintenance_meter_value, maintenance_interval_value
           FROM assets WHERE id = $1 AND tenant_id = $2`,
          [assetId, tenantId],
        );

        if (assetRes.rows.length > 0) {
          const asset = assetRes.rows[0];
          const incomingValue =
            asset.primary_meter_type === MeterType.ODOMETER_KM
              ? dto.odometerKm
              : dto.engineHours;

          if (incomingValue !== undefined && incomingValue > Number(asset.current_meter_value)) {
            let nextMaintenance = Number(asset.next_maintenance_meter_value);
            let maintenanceTriggered = false;

            if (nextMaintenance && incomingValue >= nextMaintenance) {
              maintenanceTriggered = true;

              // Mettre l'actif en révision requise
              await client.query(
                `UPDATE assets
                 SET current_meter_value = $1, status = $2, updated_at = NOW()
                 WHERE id = $3 AND tenant_id = $4`,
                [incomingValue, AssetStatus.MAINTENANCE_REQUIRED, assetId, tenantId],
              );

              // Créer l'ordre de travail préventif automatique
              await client.query(
                `INSERT INTO work_orders (tenant_id, asset_id, title, description, priority, status, trigger_meter_value, estimated_labor_hours)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [
                  tenantId,
                  assetId,
                  `Révision Préventive Télématique : Seuil ${nextMaintenance} franchi`,
                  `Déclenché automatiquement par flux Traccar. Compteur certifié : ${incomingValue}. Seuil d'intervention : ${nextMaintenance}.`,
                  WorkOrderPriority.HIGH,
                  WorkOrderStatus.SCHEDULED,
                  incomingValue,
                  3.5,
                ],
              );

              this.logger.log(`⚡ OT préventif auto généré pour ${asset.code} suite au relevé télématique ${incomingValue}`);
            } else {
              // Simple mise à jour du compteur
              await client.query(
                `UPDATE assets
                 SET current_meter_value = $1, updated_at = NOW()
                 WHERE id = $2 AND tenant_id = $3`,
                [incomingValue, assetId, tenantId],
              );
            }

            // Consigner dans meter_readings
            await client.query(
              `INSERT INTO meter_readings (tenant_id, asset_id, meter_type, value, source, is_validated, recorded_at)
               VALUES ($1, $2, $3, $4, 'TELEMATICS_TRACCAR', TRUE, $5)`,
              [tenantId, assetId, asset.primary_meter_type, incomingValue, dto.recordedAt],
            );

            assetUpdateResult = {
              assetId,
              newMeterValue: incomingValue,
              maintenanceTriggered,
            };
          }
        }
      }

      return {
        duplicate: false,
        assetId,
        position: savedPosition,
        assetUpdated: assetUpdateResult,
      };
    });

    if (txResult.duplicate) {
      return {
        duplicate: true,
        position: txResult.position,
      };
    }

    // 6. Ingestion incrémentale dans le Jumeau Numérique hors transaction appelante (évite deadlock sur `assets`)
    let vhiResult = undefined;
    if (txResult.assetId && this.digitalTwinService) {
      try {
        const frame = this.buildTelemetryFrameFromPosition(dto);
        const twinResult = await this.digitalTwinService.processTelemetryFrame(
          tenantId,
          txResult.assetId,
          frame,
        );
        vhiResult = {
          vhiScore: twinResult.vhiReport.vhiFinal,
          status: twinResult.vhiReport.operationalStatus,
          bottleneck: twinResult.vhiReport.bottleneckComponent,
          hardVeto: twinResult.vhiReport.hardVetoTriggered,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Erreur calcul physique digital twin pour asset ${txResult.assetId}: ${msg}`);
      }
    }

    return {
      duplicate: false,
      position: txResult.position,
      assetUpdated: txResult.assetUpdated,
      vhiUpdated: vhiResult,
    };
  }

  private buildTelemetryFrameFromPosition(dto: IngestPositionDto): TelemetryFrame {
    const ts = Math.floor(new Date(dto.recordedAt).getTime() / 1000);
    const attr = (dto.attributes || {}) as Record<string, unknown>;

    return {
      timestamp: ts,
      dt: 1.0,
      rpm: Number(attr.rpm ?? attr.engineRpm ?? (dto.ignition ? 1450 : 0)),
      speed_kmh: Number(dto.speed ?? attr.speed ?? 0),
      engine_load_pct: Number(attr.load ?? attr.engineLoad ?? (dto.ignition ? 45.0 : 0)),
      coolant_temp_c: Number(attr.coolantTemp ?? attr.temp ?? 88.0),
      oil_temp_c: attr.oilTemp != null ? Number(attr.oilTemp) : undefined,
      ambient_temp_c: Number(attr.ambientTemp ?? attr.ambient_temp_c ?? 25.0),
      battery_voltage_v: Number(attr.battery ?? attr.power ?? (attr.systemVoltage === 24 ? 28.0 : 13.8)),
      cranking_v_min: attr.crankingVMin != null ? Number(attr.crankingVMin) : undefined,
      map_kpa: Number(attr.map ?? attr.boost ?? 120.0),
      maf_gs: Number(attr.maf ?? 80.0),
      dpf_delta_p_kpa: Number(attr.dpfDeltaP ?? attr.dpf_pressure ?? 0.25),
      fuel_level_pct: Number(attr.fuel ?? attr.fuelLevel ?? 75.0),
      fuel_rate_lh: Number(attr.fuelRate ?? attr.consumption ?? (dto.ignition ? 18.0 : 0)),
      rail_pressure_bar: Number(attr.railPressure ?? attr.commonRail ?? 1600.0),
      stft_pct: Number(attr.stft ?? 0.0),
      ltft_pct: Number(attr.ltft ?? 0.0),
      imu_ax: Number(attr.ax ?? attr.imu_ax ?? 0.0),
      imu_ay: Number(attr.ay ?? attr.imu_ay ?? 0.0),
      imu_az: Number(attr.az ?? attr.imu_az ?? 9.81),
      ignition_on: Boolean(dto.ignition),
      vehicle_mass_kg: attr.mass ? Number(attr.mass) : 18000,
    };
  }

  /**
   * Supervision de la flotte en direct (Fleet Live)
   */
  async getFleetLive(tenantId: string): Promise<FleetLiveAsset[]> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT
           a.id as asset_id,
           a.name as asset_name,
           a.code as asset_code,
           a.category as asset_category,
           a.brand as asset_brand,
           a.model as asset_model,
           a.year as asset_year,
           a.primary_meter_type,
           a.telemetry_tier,
           a.current_meter_value,
           a.next_maintenance_meter_value,
           a.status as asset_status,
           a.vhi_score,
           a.vhi_status,
           a.bottleneck_component,
           a.physics_state,
           d.id as device_id,
           d.unique_id as device_unique_id,
           d.name as device_name,
           d.model as device_model,
           d.status as device_status,
           COALESCE(p.latitude, te.latitude) as latitude,
           COALESCE(p.longitude, te.longitude) as longitude,
           COALESCE(p.altitude, te.altitude_m) as altitude,
           COALESCE(p.course, te.heading_deg) as course,
           COALESCE(p.speed, te.speed_kmh) as speed,
           COALESCE(p.ignition, te.ignition_on) as ignition,
           COALESCE(p.recorded_at, te.time) as last_recorded_at,
           p.attributes as position_attributes,
           te.source_provider as te_source_provider,
           te.engine_rpm as te_engine_rpm,
           te.engine_load_pct as te_engine_load_pct,
           te.coolant_temp_c as te_coolant_temp_c,
           te.fuel_level_pct as te_fuel_level_pct,
           te.fuel_rate_l_h as te_fuel_rate_l_h,
           te.battery_mv as te_battery_mv,
           te.oil_pressure_kpa as te_oil_pressure_kpa,
           te.dtc_codes as te_dtc_codes,
           te.extra_iot_sensors as te_extra_iot_sensors,
           rp.recent_positions
         FROM assets a
         LEFT JOIN asset_device_bindings b ON b.asset_id = a.id AND b.is_active = TRUE AND b.approval_status = 'APPROVED'
         LEFT JOIN telematics_devices d ON d.id = b.device_id
         LEFT JOIN LATERAL (
           SELECT latitude, longitude, altitude, course, speed, ignition, recorded_at, attributes
           FROM telematics_positions
           WHERE asset_id = a.id
           ORDER BY recorded_at DESC
           LIMIT 1
         ) p ON TRUE
         LEFT JOIN LATERAL (
           SELECT time, source_provider, latitude, longitude, altitude_m, speed_kmh, heading_deg,
                  ignition_on, engine_rpm, engine_load_pct, coolant_temp_c, fuel_level_pct,
                  fuel_rate_l_h, battery_mv, oil_pressure_kpa, dtc_codes, extra_iot_sensors
           FROM telemetry_events
           WHERE tenant_id = $1 AND vehicle_id = a.id
           ORDER BY time DESC
           LIMIT 1
         ) te ON TRUE
         LEFT JOIN LATERAL (
           SELECT COALESCE(
             jsonb_agg(
               jsonb_build_object(
                 'latitude', pt.latitude,
                 'longitude', pt.longitude,
                 'altitude', pt.altitude,
                 'course', pt.course,
                 'speed', pt.speed,
                 'recordedAt', pt.recorded_at
               )
               ORDER BY pt.recorded_at ASC
             ),
             '[]'::jsonb
           ) AS recent_positions
           FROM (
             SELECT latitude, longitude, altitude, course, speed, recorded_at
             FROM telematics_positions
             WHERE tenant_id = $1 AND asset_id = a.id
               AND latitude IS NOT NULL AND longitude IS NOT NULL
               AND NOT (latitude = 0 AND longitude = 0)
             ORDER BY recorded_at DESC
             LIMIT 20
           ) pt
         ) rp ON TRUE
         WHERE a.tenant_id = $1
         ORDER BY a.name ASC`,
        [tenantId],
      );

      return res.rows.map((r) => {
        const isDue =
          r.next_maintenance_meter_value &&
          Number(r.current_meter_value) >= Number(r.next_maintenance_meter_value);
        const attrs = (r.position_attributes || {}) as Record<string, unknown>;
        const teExtra = (r.te_extra_iot_sensors || {}) as Record<string, unknown>;
        const numOrNull = (val: unknown): number | null => {
          if (val === undefined || val === null || val === '') return null;
          const n = Number(val);
          return Number.isFinite(n) ? n : null;
        };

        const teBatteryV =
          r.te_battery_mv != null ? Number((Number(r.te_battery_mv) / 1000).toFixed(2)) : null;

        const recentPositions = Array.isArray(r.recent_positions)
          ? (r.recent_positions as Array<Record<string, unknown>>)
              .map((pt) => ({
                latitude: Number(pt.latitude),
                longitude: Number(pt.longitude),
                altitude: pt.altitude != null ? Number(pt.altitude) : undefined,
                course: pt.course != null ? Number(pt.course) : undefined,
                speed: pt.speed != null ? Number(pt.speed) : 0,
                recordedAt: String(pt.recordedAt || ''),
              }))
              .filter(
                (pt) =>
                  Number.isFinite(pt.latitude) &&
                  Number.isFinite(pt.longitude) &&
                  !(pt.latitude === 0 && pt.longitude === 0),
              )
          : undefined;

        const vinRaw = teExtra.vin ?? attrs.vin;

        return {
          assetId: r.asset_id,
          assetName: typeof r.asset_name === 'string' ? r.asset_name.trim() : r.asset_name,
          assetCode: typeof r.asset_code === 'string' ? r.asset_code.trim() : r.asset_code,
          assetCategory: r.asset_category,
          brand: typeof r.asset_brand === 'string' ? r.asset_brand.trim() : undefined,
          model: typeof r.asset_model === 'string' ? r.asset_model.trim() : undefined,
          year: r.asset_year != null ? Number(r.asset_year) : undefined,
          primaryMeterType: r.primary_meter_type || undefined,
          vin: typeof vinRaw === 'string' && vinRaw.trim() ? vinRaw.trim() : null,
          telemetryTier: r.telemetry_tier || undefined,
          deviceId: r.device_id,
          deviceUniqueId: r.device_unique_id,
          deviceName: typeof r.device_name === 'string' ? r.device_name.trim() : undefined,
          deviceModel: typeof r.device_model === 'string' ? r.device_model.trim() : undefined,
          deviceStatus: (r.device_status as DeviceStatus) || DeviceStatus.OFFLINE,
          latitude: r.latitude != null ? Number(r.latitude) : undefined,
          longitude: r.longitude != null ? Number(r.longitude) : undefined,
          altitude: r.altitude != null ? Number(r.altitude) : undefined,
          course: r.course != null ? Number(r.course) : undefined,
          speed: r.speed != null ? Number(r.speed) : 0,
          ignition: r.ignition === true,
          lastRecordedAt: r.last_recorded_at,
          currentMeterValue: Number(r.current_meter_value),
          nextMaintenanceMeterValue: r.next_maintenance_meter_value
            ? Number(r.next_maintenance_meter_value)
            : undefined,
          maintenanceDue: Boolean(isDue),
          vhiScore: r.vhi_score != null ? Number(r.vhi_score) : 100.0,
          vhiStatus: r.vhi_status || 'OPTIMAL',
          bottleneckComponent: r.bottleneck_component || undefined,
          physicsState:
            r.physics_state && typeof r.physics_state === 'object'
              ? (r.physics_state as Record<string, unknown>)
              : null,
          recentPositions: recentPositions && recentPositions.length > 0 ? recentPositions : undefined,
          sourceProvider:
            typeof attrs.sourceProvider === 'string'
              ? attrs.sourceProvider
              : typeof r.te_source_provider === 'string'
                ? r.te_source_provider
                : undefined,
          engineRpm: numOrNull(attrs.engineRpm ?? attrs.rpm ?? r.te_engine_rpm),
          engineLoadPct: numOrNull(attrs.engineLoadPct ?? r.te_engine_load_pct),
          coolantTempC: numOrNull(attrs.coolantTempC ?? attrs.coolantTemp ?? r.te_coolant_temp_c),
          fuelLevelPct: numOrNull(
            attrs.fuelLevelPct ?? attrs.fuelLevel ?? attrs.fuel ?? r.te_fuel_level_pct,
          ),
          fuelRateLPerHour: numOrNull(attrs.fuelRateLPerHour ?? r.te_fuel_rate_l_h),
          batteryVoltageV: numOrNull(
            attrs.batteryVoltageV ?? attrs.power ?? attrs.battery ?? teBatteryV,
          ),
          satellitesCount: numOrNull(
            attrs.satellitesCount ?? attrs.sat ?? teExtra.satellitesCount,
          ),
          hdop: numOrNull(attrs.hdop ?? teExtra.hdop),
          gsmSignalDbm: numOrNull(
            attrs.gsmSignalLevel ?? attrs.rssi ?? teExtra.gsmSignalLevel,
          ),
          oilPressureKpa: numOrNull(attrs.oilPressureKpa ?? r.te_oil_pressure_kpa),
          dtcCodes: Array.isArray(attrs.dtcCodes)
            ? attrs.dtcCodes.map(String)
            : Array.isArray(r.te_dtc_codes)
              ? r.te_dtc_codes.map(String)
              : undefined,
        };
      });
    });
  }

  /**
   * État de santé de la passerelle Traccar et de l'ingestion
   */
  async getGatewayHealth(tenantId: string): Promise<TraccarGatewayHealth> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const adapterHealth = await this.traccarAdapter.checkHealth();

      const [devicesCountRes, bindingsCountRes] = await Promise.all([
        client.query(`SELECT COUNT(*) as c FROM telematics_devices WHERE tenant_id = $1`, [tenantId]),
        client.query(`SELECT COUNT(*) as c FROM asset_device_bindings WHERE tenant_id = $1 AND is_active = TRUE`, [tenantId]),
      ]);

      return {
        ...adapterHealth,
        deviceCount: parseInt(devicesCountRes.rows[0].c, 10),
        activeBindingsCount: parseInt(bindingsCountRes.rows[0].c, 10),
      };
    });
  }

  private mapDevice(row: TelematicsDeviceDatabaseRow): TelematicsDevice {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      uniqueId: row.unique_id,
      hardwareImei: row.hardware_imei || undefined,
      name: row.name,
      model: row.model,
      status: row.status as DeviceStatus,
      traccarId: row.traccar_id,
      lastUpdate: row.last_update,
      assignedBy: row.assigned_by_email || undefined,
      assignedAt: row.assigned_at ? new Date(row.assigned_at).toISOString() : undefined,
      attributes: row.attributes,
      createdAt: row.created_at,
    };
  }

  private mapPosition(row: CanonicalPositionDatabaseRow): CanonicalPosition {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      traccarPositionId: String(row.traccar_position_id ?? ''),
      deviceId: row.device_id,
      assetId: row.asset_id,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      speed: Number(row.speed),
      altitude: row.altitude ? Number(row.altitude) : undefined,
      course: row.course ? Number(row.course) : undefined,
      ignition: Boolean(row.ignition),
      odometerKm: row.odometer_km ? Number(row.odometer_km) : undefined,
      engineHours: row.engine_hours ? Number(row.engine_hours) : undefined,
      recordedAt: row.recorded_at,
      createdAt: row.created_at,
      attributes: row.attributes,
    };
  }
}
