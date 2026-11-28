import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { RecordMeterReadingDto } from './dto/record-meter-reading.dto';
import { GatewaySyncService } from '../telematics/gateway-sync.service';
import { TelemetryStorageService } from '../fleet-intelligence/services/telemetry-storage.service';
import { OperationalEvidenceService } from '../evidence/operational-evidence.service';
import { EvidenceLevel } from '../decisions/decisions.service';
import {
  Asset,
  AssetBoundDeviceSummary,
  AssetCategory,
  AssetStatus,
  DataOrigin,
  DeviceStatus,
  MeterReading,
  MeterReadingResponse,
  MeterSource,
  TelematicsDevice,
  UserRole,
  WorkOrderPriority,
  WorkOrderStatus,
} from '@docteurflotte/contracts';

export interface AssetDatabaseRow {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  category: AssetCategory;
  brand?: string | null;
  model?: string | null;
  year?: string | number | null;
  status: Asset['status'];
  data_origin: Asset['dataOrigin'];
  primary_meter_type: Asset['primaryMeterType'];
  current_meter_value: string | number;
  maintenance_interval_value?: string | number | null;
  next_maintenance_meter_value?: string | number | null;
  bound_device_id?: string | null;
  bound_device_unique_id?: string | null;
  bound_device_name?: string | null;
  bound_device_model?: string | null;
  bound_device_status?: string | null;
  bound_device_traccar_id?: number | string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface MeterReadingDatabaseRow {
  id: string;
  tenant_id: string;
  asset_id: string;
  meter_type: MeterReading['meterType'];
  value: string | number;
  source: MeterReading['source'];
  recorded_at: string | Date;
  is_validated: boolean;
  validation_error?: string | null;
}

@Injectable()
export class AssetsService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Optional() private readonly gatewaySync?: GatewaySyncService,
    @Optional() private readonly telemetryStorage?: TelemetryStorageService,
    @Optional() private readonly evidenceService?: OperationalEvidenceService,
  ) {}

  /**
   * Crée un nouvel actif opérationnel avec compteur initial, révision projetée
   * et (optionnel) création/appairage immédiat d'un boîtier télématique par IMEI.
   */
  async createAsset(
    tenantId: string,
    dto: CreateAssetDto,
    options?: { actorRole?: UserRole | string; actorEmail?: string },
  ): Promise<Asset> {
    const cleanImei = dto.telematicsImei?.trim();
    const cleanDeviceId = dto.telematicsDeviceId?.trim();

    if (cleanImei && options?.actorRole && options.actorRole !== UserRole.PLATFORM_ADMIN) {
      throw new ForbiddenException(
        "La création libre de boîtier GPS par IMEI est réservée à l'administrateur SaaS. Sélectionnez un boîtier déjà attribué à votre organisation.",
      );
    }

    if (cleanImei) {
      await this.gatewaySync?.assertImeiAvailableForTenant(tenantId, cleanImei);
    }

    let createdOrBoundDevice: TelematicsDevice | null = null;
    let shouldPushDevice = false;

    const asset = await this.databaseService.withTenantContext(tenantId, async (client) => {
      const tenantRes = await client.query('SELECT data_origin FROM tenants WHERE id = $1', [tenantId]);
      const dataOrigin = tenantRes.rows[0]?.data_origin || DataOrigin.USER_ENTRY;

      const nextMaintenance = dto.maintenanceIntervalValue
        ? Number(dto.initialMeterValue) + Number(dto.maintenanceIntervalValue)
        : null;

      const assetRes = await client.query(
        `INSERT INTO assets (
          tenant_id, name, code, category, brand, model, year,
          status, data_origin, primary_meter_type, current_meter_value,
          maintenance_interval_value, next_maintenance_meter_value
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING *`,
        [
          tenantId,
          dto.name,
          dto.code,
          dto.category,
          dto.brand || null,
          dto.model || null,
          dto.year || null,
          AssetStatus.OPERATIONAL,
          dataOrigin,
          dto.primaryMeterType,
          dto.initialMeterValue,
          dto.maintenanceIntervalValue || null,
          nextMaintenance,
        ],
      );

      const mappedAsset = this.mapAsset(assetRes.rows[0]);

      await client.query(
        `INSERT INTO meter_readings (
          tenant_id, asset_id, meter_type, value, source, is_validated
        ) VALUES ($1, $2, $3, $4, $5, true)`,
        [tenantId, mappedAsset.id, dto.primaryMeterType, dto.initialMeterValue, MeterSource.MANUAL],
      );

      if (cleanDeviceId) {
        const devRes = await client.query(
          `SELECT * FROM telematics_devices WHERE id = $1 AND tenant_id = $2`,
          [cleanDeviceId, tenantId],
        );
        if (devRes.rows.length === 0) {
          throw new BadRequestException(
            `Boîtier télématique ${cleanDeviceId} introuvable dans votre organisation.`,
          );
        }
        const devRow = devRes.rows[0];
        await client.query(
          `UPDATE asset_device_bindings
           SET approval_status = 'REJECTED',
               rejection_reason = 'Remplacé par une nouvelle demande lors de la création actif',
               is_active = FALSE,
               unbound_at = NOW()
           WHERE tenant_id = $1 AND device_id = $2 AND approval_status = 'PENDING_ADMIN_APPROVAL'`,
          [tenantId, devRow.id],
        );
        await client.query(
          `INSERT INTO asset_device_bindings
           (tenant_id, asset_id, device_id, bound_at, is_active, approval_status, requested_by_email)
           VALUES ($1, $2, $3, NOW(), FALSE, 'PENDING_ADMIN_APPROVAL', $4)`,
          [tenantId, mappedAsset.id, devRow.id, options?.actorEmail || null],
        );
        createdOrBoundDevice = {
          id: devRow.id,
          tenantId: devRow.tenant_id,
          uniqueId: devRow.unique_id,
          name: devRow.name,
          model: devRow.model || undefined,
          status: (devRow.status as DeviceStatus) || DeviceStatus.ONLINE,
          traccarId: devRow.traccar_id ? Number(devRow.traccar_id) : undefined,
          attributes: devRow.attributes,
          createdAt: devRow.created_at,
        };
      } else if (cleanImei) {
        const devName =
          dto.telematicsDeviceName?.trim() || `GPS ${dto.code.trim()} (${dto.name.trim()})`;
        const devModel = dto.telematicsDeviceModel?.trim() || 'Teltonika FMB920';

        const devRes = await client.query(
          `INSERT INTO telematics_devices (tenant_id, unique_id, name, model, attributes)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (tenant_id, unique_id) DO UPDATE
           SET name = COALESCE(NULLIF(EXCLUDED.name, ''), telematics_devices.name),
               model = COALESCE(EXCLUDED.model, telematics_devices.model)
           RETURNING *`,
          [
            tenantId,
            cleanImei,
            devName,
            devModel,
            JSON.stringify({ createdWithAssetCode: dto.code.trim() }),
          ],
        );
        const devRow = devRes.rows[0];
        await client.query(
          `UPDATE asset_device_bindings
           SET approval_status = 'REJECTED',
               rejection_reason = 'Remplacé par une nouvelle demande lors de la création actif',
               is_active = FALSE,
               unbound_at = NOW()
           WHERE tenant_id = $1 AND device_id = $2 AND approval_status = 'PENDING_ADMIN_APPROVAL'`,
          [tenantId, devRow.id],
        );
        await client.query(
          `INSERT INTO asset_device_bindings
           (tenant_id, asset_id, device_id, bound_at, is_active, approval_status, requested_by_email)
           VALUES ($1, $2, $3, NOW(), FALSE, 'PENDING_ADMIN_APPROVAL', $4)`,
          [tenantId, mappedAsset.id, devRow.id, options?.actorEmail || null],
        );
        createdOrBoundDevice = {
          id: devRow.id,
          tenantId: devRow.tenant_id,
          uniqueId: devRow.unique_id,
          name: devRow.name,
          model: devRow.model || undefined,
          status: (devRow.status as DeviceStatus) || DeviceStatus.ONLINE,
          traccarId: devRow.traccar_id ? Number(devRow.traccar_id) : undefined,
          attributes: devRow.attributes,
          createdAt: devRow.created_at,
        };
        shouldPushDevice = dto.syncToGateways !== false;
      }

      if (createdOrBoundDevice) {
        mappedAsset.boundDevice = {
          deviceId: createdOrBoundDevice.id,
          uniqueId: createdOrBoundDevice.uniqueId,
          name: createdOrBoundDevice.name,
          model: createdOrBoundDevice.model,
          status: createdOrBoundDevice.status,
          traccarId: createdOrBoundDevice.traccarId,
        };
      }

      return mappedAsset;
    });

    if (createdOrBoundDevice) {
      await this.telemetryStorage?.invalidateImeiCache(
        (createdOrBoundDevice as TelematicsDevice).uniqueId,
      );
      if (shouldPushDevice && this.gatewaySync) {
        await this.gatewaySync.pushDeviceToConfiguredGateways(
          tenantId,
          createdOrBoundDevice as TelematicsDevice,
        );
      }
    }

    return asset;
  }

  /**
   * Liste les actifs de l'organisation connectée sous RLS (avec boîtier télématique actif éventuel).
   */
  async listAssets(tenantId: string, category?: AssetCategory): Promise<Asset[]> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      let query = `
        SELECT a.*,
               d.id AS bound_device_id,
               d.unique_id AS bound_device_unique_id,
               d.name AS bound_device_name,
               d.model AS bound_device_model,
               d.status AS bound_device_status,
               d.traccar_id AS bound_device_traccar_id
        FROM assets a
        LEFT JOIN asset_device_bindings b
          ON b.asset_id = a.id AND b.tenant_id = a.tenant_id AND b.is_active = TRUE AND b.approval_status = 'APPROVED'
        LEFT JOIN telematics_devices d
          ON d.id = b.device_id AND d.tenant_id = a.tenant_id
        WHERE a.tenant_id = $1`;
      const params: (string | AssetCategory)[] = [tenantId];

      if (category) {
        query += ' AND a.category = $2';
        params.push(category);
      }

      query += ' ORDER BY a.created_at DESC';
      const res = await client.query<AssetDatabaseRow>(query, params);
      return res.rows.map((row) => this.mapAsset(row));
    });
  }

  /**
   * Obtient un actif spécifique par son ID.
   */
  async getAssetById(tenantId: string, id: string): Promise<Asset> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query<AssetDatabaseRow>(
        `SELECT a.*,
                d.id AS bound_device_id,
                d.unique_id AS bound_device_unique_id,
                d.name AS bound_device_name,
                d.model AS bound_device_model,
                d.status AS bound_device_status,
                d.traccar_id AS bound_device_traccar_id
         FROM assets a
         LEFT JOIN asset_device_bindings b
           ON b.asset_id = a.id AND b.tenant_id = a.tenant_id AND b.is_active = TRUE
         LEFT JOIN telematics_devices d
           ON d.id = b.device_id AND d.tenant_id = a.tenant_id
         WHERE a.id = $1 AND a.tenant_id = $2`,
        [id, tenantId],
      );
      if (res.rowCount === 0) {
        throw new NotFoundException('Actif introuvable.');
      }
      return this.mapAsset(res.rows[0]);
    });
  }

  /**
   * Met à jour un actif opérationnel sous RLS.
   */
  async updateAsset(
    tenantId: string,
    id: string,
    dto: Partial<CreateAssetDto>,
  ): Promise<Asset> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE assets
         SET name = COALESCE($1, name),
             code = COALESCE($2, code),
             category = COALESCE($3, category),
             brand = COALESCE($4, brand),
             model = COALESCE($5, model),
             year = COALESCE($6, year),
             maintenance_interval_value = COALESCE($7, maintenance_interval_value),
             updated_at = NOW()
         WHERE id = $8 AND tenant_id = $9
         RETURNING *`,
        [
          dto.name,
          dto.code,
          dto.category,
          dto.brand,
          dto.model,
          dto.year,
          dto.maintenanceIntervalValue,
          id,
          tenantId,
        ],
      );
      if (res.rowCount === 0) {
        throw new NotFoundException('Actif introuvable.');
      }
      return this.mapAsset(res.rows[0]);
    });
  }

  /**
   * Supprime un actif opérationnel sous RLS.
   */
  async deleteAsset(tenantId: string, id: string): Promise<{ success: boolean }> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query('DELETE FROM assets WHERE id = $1 AND tenant_id = $2', [
        id,
        tenantId,
      ]);
      if (res.rowCount === 0) {
        throw new NotFoundException('Actif introuvable.');
      }
      return { success: true };
    });
  }

  /**
   * Enregistre un relevé de compteur, analyse les régressions (recul compteur)
   * et déclenche un ordre de travail préventif si le seuil est franchi.
   */
  async recordMeterReading(
    tenantId: string,
    assetId: string,
    dto: RecordMeterReadingDto,
  ): Promise<MeterReadingResponse> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const assetRes = await client.query(
        'SELECT * FROM assets WHERE id = $1 AND tenant_id = $2',
        [assetId, tenantId],
      );
      if (assetRes.rowCount === 0) {
        throw new NotFoundException('Actif introuvable.');
      }
      const assetRow = assetRes.rows[0];
      const currentVal = Number(assetRow.current_meter_value);

      const settingsRes = await client.query(
        'SELECT alert_thresholds FROM tenant_settings WHERE tenant_id = $1',
        [tenantId],
      );
      const thresholds = settingsRes.rows[0]?.alert_thresholds || {};
      const rollbackTolerance = Number(thresholds.odometerRollbackToleranceKm ?? 0);

      const newValue = Number(dto.value);
      const source = dto.source || MeterSource.MANUAL;

      if (newValue < currentVal - rollbackTolerance) {
        const readingRes = await client.query(
          `INSERT INTO meter_readings (
            tenant_id, asset_id, meter_type, value, source, is_validated, validation_error
          ) VALUES ($1, $2, $3, $4, $5, false, 'METER_ROLLBACK_DETECTED')
          RETURNING *`,
          [tenantId, assetId, dto.meterType, newValue, source],
        );

        if (this.evidenceService) {
          try {
            await client.query('SAVEPOINT sp_meter_rollback_ev');
            await this.evidenceService.recordEvidence(
              {
                tenantId,
                sourceType: 'METER_READING',
                sourceRecordId: readingRes.rows[0].id,
                assetId,
                evidenceType: 'METER_ROLLBACK_DETECTED',
                evidenceLevel: EvidenceLevel.P2_DETERMINISTIC_PROOF,
                originalValue: { attemptedValue: newValue, currentValidatedValue: currentVal },
                unit: dto.meterType,
                observedAt: new Date(readingRes.rows[0].recorded_at).toISOString(),
                validationStatus: 'CONTRADICTORY',
                qualityStatus: 'UNRELIABLE',
                provenance: source,
              },
              client,
            );
            await client.query('RELEASE SAVEPOINT sp_meter_rollback_ev');
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT sp_meter_rollback_ev').catch(() => null);
          }
        }

        return {
          success: false,
          reading: this.mapMeterReading(readingRes.rows[0]),
          currentValue: currentVal,
          rollbackDetected: true,
          maintenanceTriggered: false,
          message: `Anomalie métrologique : relevé (${newValue}) inférieur au compteur validé (${currentVal}). Rejeté sous alerte recul.`,
        };
      }

      const readingRes = await client.query(
        `INSERT INTO meter_readings (
          tenant_id, asset_id, meter_type, value, source, is_validated
        ) VALUES ($1, $2, $3, $4, $5, true)
        RETURNING *`,
        [tenantId, assetId, dto.meterType, newValue, source],
      );

      if (this.evidenceService) {
        try {
          await client.query('SAVEPOINT sp_meter_valid_ev');
          await this.evidenceService.recordEvidence(
            {
              tenantId,
              sourceType: 'METER_READING',
              sourceRecordId: readingRes.rows[0].id,
              assetId,
              evidenceType: 'METER_READING_VALIDATED',
              evidenceLevel:
                source === MeterSource.MANUAL
                  ? EvidenceLevel.P4_MANUAL_ENTRY
                  : EvidenceLevel.P3_FIELD_DOCUMENT,
              originalValue: { value: newValue, previousValue: currentVal },
              unit: dto.meterType,
              observedAt: new Date(readingRes.rows[0].recorded_at).toISOString(),
              validationStatus: 'VALIDATED',
              qualityStatus: source === MeterSource.MANUAL ? 'MEDIUM' : 'HIGH',
              provenance: source,
            },
            client,
          );
          await client.query('RELEASE SAVEPOINT sp_meter_valid_ev');
        } catch {
          await client.query('ROLLBACK TO SAVEPOINT sp_meter_valid_ev').catch(() => null);
        }
      }

      await client.query(
        'UPDATE assets SET current_meter_value = $1, updated_at = NOW() WHERE id = $2',
        [newValue, assetId],
      );

      let maintenanceTriggered = false;
      const nextMaintenance = assetRow.next_maintenance_meter_value
        ? Number(assetRow.next_maintenance_meter_value)
        : null;

      if (nextMaintenance !== null && newValue >= nextMaintenance) {
        maintenanceTriggered = true;

        await client.query(
          `INSERT INTO work_orders (
            tenant_id, asset_id, title, description, priority, status, trigger_meter_value
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            tenantId,
            assetId,
            `Révision préventive cyclique (${assetRow.primary_meter_type} : ${newValue})`,
            `Déclenchement automatique suite au franchissement du seuil d'entretien (${nextMaintenance}).`,
            WorkOrderPriority.HIGH,
            WorkOrderStatus.SCHEDULED,
            newValue,
          ],
        );

        await client.query(
          'UPDATE assets SET status = $1, updated_at = NOW() WHERE id = $2',
          [AssetStatus.MAINTENANCE_REQUIRED, assetId],
        );
      }

      return {
        success: true,
        reading: this.mapMeterReading(readingRes.rows[0]),
        currentValue: newValue,
        rollbackDetected: false,
        maintenanceTriggered,
        message: maintenanceTriggered
          ? `Compteur mis à jour (${newValue}). Seuil d'entretien franchi : Ordre de travail préventif généré !`
          : `Compteur mis à jour avec succès (${newValue}).`,
      };
    });
  }

  async listMeterReadings(tenantId: string, assetId: string): Promise<MeterReading[]> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        'SELECT * FROM meter_readings WHERE asset_id = $1 AND tenant_id = $2 ORDER BY recorded_at DESC',
        [assetId, tenantId],
      );
      return res.rows.map((row) => this.mapMeterReading(row));
    });
  }

  private mapAsset(row: AssetDatabaseRow): Asset {
    const boundDevice: AssetBoundDeviceSummary | undefined = row.bound_device_id
      ? {
          deviceId: row.bound_device_id,
          uniqueId: row.bound_device_unique_id || '',
          name: row.bound_device_name || row.bound_device_unique_id || 'Boîtier GPS',
          model: row.bound_device_model || undefined,
          status: row.bound_device_status || DeviceStatus.UNKNOWN,
          traccarId:
            row.bound_device_traccar_id != null ? Number(row.bound_device_traccar_id) : undefined,
        }
      : undefined;

    return {
      id: row.id,
      tenantId: row.tenant_id,
      name: typeof row.name === 'string' ? row.name.trim() : row.name,
      code: typeof row.code === 'string' ? row.code.trim() : row.code,
      category: row.category,
      brand: typeof row.brand === 'string' ? row.brand.trim() : row.brand || undefined,
      model: typeof row.model === 'string' ? row.model.trim() : row.model || undefined,
      year: row.year ? Number(row.year) : undefined,
      status: row.status,
      dataOrigin: row.data_origin,
      primaryMeterType: row.primary_meter_type,
      currentMeterValue: Number(row.current_meter_value),
      maintenanceIntervalValue: row.maintenance_interval_value
        ? Number(row.maintenance_interval_value)
        : undefined,
      nextMaintenanceMeterValue: row.next_maintenance_meter_value
        ? Number(row.next_maintenance_meter_value)
        : undefined,
      ...(boundDevice ? { boundDevice } : {}),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private mapMeterReading(row: MeterReadingDatabaseRow): MeterReading {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      assetId: row.asset_id,
      meterType: row.meter_type,
      value: Number(row.value),
      source: row.source,
      recordedAt: new Date(row.recorded_at).toISOString(),
      isValidated: Boolean(row.is_validated),
      validationError: row.validation_error || undefined,
    };
  }
}
