import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AdminAssignDeviceDto,
  AdminGatewayDiscoveredDevice,
  AdminReviewBindingDto,
  AssetDeviceBinding,
  BindingApprovalStatus,
  DeviceStatus,
  TelematicsDevice,
} from '@docteurflotte/contracts';
import { DatabaseService } from '../../database/database.service';
import { GatewaySyncService } from '../../telematics/gateway-sync.service';
import { TelemetryStorageService } from '../../fleet-intelligence/services/telemetry-storage.service';

@Injectable()
export class AdminTelematicsService {
  private readonly logger = new Logger(AdminTelematicsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly gatewaySync: GatewaySyncService,
    @Optional() private readonly telemetryStorage?: TelemetryStorageService,
  ) {}

  private mapDeviceRow(r: Record<string, any>): TelematicsDevice {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      tenantName: r.tenant_name || undefined,
      traccarId: r.traccar_id != null ? Number(r.traccar_id) : undefined,
      uniqueId: r.unique_id,
      hardwareImei: r.hardware_imei || undefined,
      name: r.name,
      model: r.model || undefined,
      status: (r.status as DeviceStatus) || DeviceStatus.ONLINE,
      lastUpdate: r.last_update ? new Date(r.last_update).toISOString() : undefined,
      assignedBy: r.assigned_by_email || undefined,
      assignedAt: r.assigned_at ? new Date(r.assigned_at).toISOString() : undefined,
      attributes: (r.attributes as Record<string, unknown>) || {},
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  private mapBindingRow(r: Record<string, any>): AssetDeviceBinding {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      tenantName: r.tenant_name || undefined,
      assetId: r.asset_id,
      deviceId: r.device_id,
      boundAt: new Date(r.bound_at).toISOString(),
      unboundAt: r.unbound_at ? new Date(r.unbound_at).toISOString() : undefined,
      isActive: Boolean(r.is_active),
      approvalStatus:
        (r.approval_status as BindingApprovalStatus) || BindingApprovalStatus.PENDING_ADMIN_APPROVAL,
      requestedByEmail: r.requested_by_email || undefined,
      reviewedByEmail: r.reviewed_by_email || undefined,
      reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : undefined,
      rejectionReason: r.rejection_reason || undefined,
      createdAt: new Date(r.created_at).toISOString(),
      assetName: r.asset_name || undefined,
      assetCode: r.asset_code || undefined,
      deviceName: r.device_name || undefined,
      deviceUniqueId: r.device_unique_id || undefined,
      deviceModel: r.device_model || undefined,
    };
  }

  async listAllDevices(): Promise<TelematicsDevice[]> {
    const pool = this.databaseService.getPool();
    if (!pool) return [];

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);
      const res = await client.query(
        `SELECT d.*, t.name AS tenant_name
         FROM telematics_devices d
         JOIN tenants t ON t.id = d.tenant_id
         ORDER BY COALESCE(d.assigned_at, d.created_at) DESC`,
      );
      await client.query('COMMIT');
      return res.rows.map((r) => this.mapDeviceRow(r));
    } catch (err) {
      await client.query('ROLLBACK').catch(() => null);
      throw err;
    } finally {
      client.release();
    }
  }

  async discoverGatewayDevices(): Promise<AdminGatewayDiscoveredDevice[]> {
    const remote = await this.gatewaySync.discoverRemoteGatewayDevices();
    const pool = this.databaseService.getPool();
    const ownerMap = new Map<string, { tenantId: string; tenantName: string }>();

    if (pool) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);
        const res = await client.query<{
          unique_id: string;
          hardware_imei: string | null;
          tenant_id: string;
          tenant_name: string;
        }>(
          `SELECT d.unique_id, d.hardware_imei, d.tenant_id, t.name AS tenant_name
           FROM telematics_devices d
           JOIN tenants t ON t.id = d.tenant_id`,
        );
        await client.query('COMMIT');
        for (const row of res.rows) {
          ownerMap.set(row.unique_id.trim(), {
            tenantId: row.tenant_id,
            tenantName: row.tenant_name,
          });
          if (row.hardware_imei?.trim()) {
            ownerMap.set(row.hardware_imei.trim(), {
              tenantId: row.tenant_id,
              tenantName: row.tenant_name,
            });
          }
        }
      } catch {
        await client.query('ROLLBACK').catch(() => null);
      } finally {
        client.release();
      }
    }

    return remote.map((d) => {
      const owner = ownerMap.get(d.uniqueId.trim());
      return {
        ...d,
        assignedTenantId: owner?.tenantId,
        assignedTenantName: owner?.tenantName,
      };
    });
  }

  async assignDeviceToTenant(
    dto: AdminAssignDeviceDto,
    adminEmail: string,
  ): Promise<TelematicsDevice> {
    const cleanUniqueId = dto.uniqueId?.trim();
    const cleanTenantId = dto.tenantId?.trim();
    const cleanName = dto.name?.trim();
    const cleanHardwareImei = dto.hardwareImei?.trim() || null;

    if (!cleanUniqueId || cleanUniqueId.length < 3) {
      throw new BadRequestException("L'identifiant unique (uniqueId / ident) du boîtier est requis.");
    }
    if (!cleanTenantId) {
      throw new BadRequestException("L'organisation (tenantId) bénéficiaire est requise.");
    }
    if (!cleanName) {
      throw new BadRequestException('La désignation du boîtier est requise.');
    }

    const pool = this.databaseService.getPool();
    if (!pool) throw new BadRequestException('Base de données indisponible.');

    const client = await pool.connect();
    let assignedRow: Record<string, any>;
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);

      const tenantCheck = await client.query<{ id: string; name: string }>(
        `SELECT id, name FROM tenants WHERE id = $1 LIMIT 1`,
        [cleanTenantId],
      );
      if (tenantCheck.rows.length === 0) {
        throw new NotFoundException(`Organisation ${cleanTenantId} introuvable.`);
      }
      const targetTenantName = tenantCheck.rows[0].name;

      const existingRes = await client.query(
        `SELECT d.*, t.name AS tenant_name
         FROM telematics_devices d
         JOIN tenants t ON t.id = d.tenant_id
         WHERE d.unique_id = $1
            OR ($2::text IS NOT NULL AND d.hardware_imei = $2::text)
         LIMIT 1`,
        [cleanUniqueId, cleanHardwareImei],
      );

      if (existingRes.rows.length > 0) {
        const existing = existingRes.rows[0];
        if (existing.tenant_id !== cleanTenantId && !dto.allowReassign) {
          throw new ConflictException(
            `Ce boîtier (${existing.unique_id}) appartient exclusivement à l'organisation « ${existing.tenant_name} ». Activez la réattribution explicite si nécessaire.`,
          );
        }

        if (existing.tenant_id !== cleanTenantId) {
          // Désactiver et révoquer les appairages de l'ancien tenant avant réattribution exclusive
          await client.query(
            `UPDATE asset_device_bindings
             SET is_active = FALSE,
                 unbound_at = COALESCE(unbound_at, NOW()),
                 approval_status = CASE
                   WHEN approval_status = 'PENDING_ADMIN_APPROVAL' THEN 'REJECTED'
                   ELSE approval_status
                 END,
                 rejection_reason = CASE
                   WHEN approval_status = 'PENDING_ADMIN_APPROVAL' THEN 'Boîtier réattribué par Admin SaaS'
                   ELSE rejection_reason
                 END
             WHERE device_id = $1
               AND (is_active = TRUE OR approval_status = 'PENDING_ADMIN_APPROVAL')`,
            [existing.id],
          );
        }

        const updRes = await client.query(
          `UPDATE telematics_devices
           SET tenant_id = $1,
               unique_id = $2,
               hardware_imei = COALESCE($3, hardware_imei),
               name = $4,
               model = COALESCE($5, model),
               traccar_id = COALESCE($6, traccar_id),
               assigned_by_email = $7,
               assigned_at = NOW()
           WHERE id = $8
           RETURNING *`,
          [
            cleanTenantId,
            cleanUniqueId,
            cleanHardwareImei,
            cleanName,
            dto.model?.trim() || null,
            dto.traccarId ?? null,
            adminEmail,
            existing.id,
          ],
        );
        assignedRow = { ...updRes.rows[0], tenant_name: targetTenantName };
      } else {
        const insRes = await client.query(
          `INSERT INTO telematics_devices
           (tenant_id, unique_id, hardware_imei, name, model, traccar_id, status, assigned_by_email, assigned_at, attributes)
           VALUES ($1, $2, $3, $4, $5, $6, 'ONLINE', $7, NOW(), $8)
           RETURNING *`,
          [
            cleanTenantId,
            cleanUniqueId,
            cleanHardwareImei,
            cleanName,
            dto.model?.trim() || null,
            dto.traccarId ?? null,
            adminEmail,
            JSON.stringify({ assignedByAdmin: true }),
          ],
        );
        assignedRow = { ...insRes.rows[0], tenant_name: targetTenantName };
      }

      await client.query(
        `INSERT INTO platform_audit_logs (actor_email, action, target_entity, target_id, after_state, notes)
         VALUES ($1, 'ASSIGN_TELEMATICS_DEVICE', 'telematics_devices', $2, $3, $4)`,
        [
          adminEmail,
          assignedRow.id,
          JSON.stringify({
            uniqueId: cleanUniqueId,
            hardwareImei: cleanHardwareImei,
            tenantId: cleanTenantId,
            tenantName: targetTenantName,
          }),
          `Attribution exclusive du boîtier ${cleanUniqueId} à ${targetTenantName}`,
        ],
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => null);
      throw err;
    } finally {
      client.release();
    }

    await this.telemetryStorage?.invalidateImeiCache(cleanUniqueId);
    if (cleanHardwareImei) {
      await this.telemetryStorage?.invalidateImeiCache(cleanHardwareImei);
    }

    const mapped = this.mapDeviceRow(assignedRow);

    if (dto.syncToGateways !== false) {
      await this.gatewaySync.pushDeviceToConfiguredGateways(cleanTenantId, mapped).catch((err) => {
        this.logger.warn(
          `Push passerelle post-attribution ignoré: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }

    return mapped;
  }

  async listBindingsForReview(status?: string): Promise<AssetDeviceBinding[]> {
    const pool = this.databaseService.getPool();
    if (!pool) return [];

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);

      const params: string[] = [];
      let whereClause = '';
      if (status && status !== 'ALL') {
        params.push(status);
        whereClause = 'WHERE b.approval_status = $1';
      }

      const res = await client.query(
        `SELECT b.*,
                t.name AS tenant_name,
                a.name AS asset_name,
                a.code AS asset_code,
                d.name AS device_name,
                d.unique_id AS device_unique_id,
                d.model AS device_model
         FROM asset_device_bindings b
         JOIN tenants t ON t.id = b.tenant_id
         JOIN assets a ON a.id = b.asset_id
         JOIN telematics_devices d ON d.id = b.device_id
         ${whereClause}
         ORDER BY (b.approval_status = 'PENDING_ADMIN_APPROVAL') DESC, b.created_at DESC
         LIMIT 200`,
        params,
      );
      await client.query('COMMIT');
      return res.rows.map((r) => this.mapBindingRow(r));
    } catch (err) {
      await client.query('ROLLBACK').catch(() => null);
      throw err;
    } finally {
      client.release();
    }
  }

  async reviewBinding(
    bindingId: string,
    dto: AdminReviewBindingDto,
    adminEmail: string,
  ): Promise<AssetDeviceBinding> {
    if (dto.decision !== 'APPROVE' && dto.decision !== 'REJECT') {
      throw new BadRequestException("La décision doit être 'APPROVE' ou 'REJECT'.");
    }

    const pool = this.databaseService.getPool();
    if (!pool) throw new BadRequestException('Base de données indisponible.');

    const client = await pool.connect();
    let updatedRow: Record<string, any>;
    let deviceUniqueId = '';

    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);

      const existingRes = await client.query(
        `SELECT b.*, t.name AS tenant_name, a.name AS asset_name, a.code AS asset_code,
                d.name AS device_name, d.unique_id AS device_unique_id, d.model AS device_model
         FROM asset_device_bindings b
         JOIN tenants t ON t.id = b.tenant_id
         JOIN assets a ON a.id = b.asset_id
         JOIN telematics_devices d ON d.id = b.device_id
         WHERE b.id = $1
         FOR UPDATE`,
        [bindingId],
      );

      if (existingRes.rows.length === 0) {
        throw new NotFoundException(`Demande d'appairage ${bindingId} introuvable.`);
      }

      const existing = existingRes.rows[0];
      deviceUniqueId = existing.device_unique_id;

      if (dto.decision === 'APPROVE') {
        // Désactiver les anciens appairages actifs pour cet actif ou ce boîtier avant activation
        await client.query(
          `UPDATE asset_device_bindings
           SET is_active = FALSE, unbound_at = NOW()
           WHERE id <> $1
             AND (asset_id = $2 OR device_id = $3)
             AND is_active = TRUE`,
          [bindingId, existing.asset_id, existing.device_id],
        );

        const approveRes = await client.query(
          `UPDATE asset_device_bindings
           SET approval_status = 'APPROVED',
               is_active = TRUE,
               bound_at = NOW(),
               unbound_at = NULL,
               reviewed_by_email = $2,
               reviewed_at = NOW(),
               rejection_reason = NULL
           WHERE id = $1
           RETURNING *`,
          [bindingId, adminEmail],
        );
        updatedRow = {
          ...existing,
          ...approveRes.rows[0],
        };
      } else {
        const reason = dto.rejectionReason?.trim() || 'Non conforme à la vérification réglementaire DZ.';
        const rejectRes = await client.query(
          `UPDATE asset_device_bindings
           SET approval_status = 'REJECTED',
               is_active = FALSE,
               unbound_at = COALESCE(unbound_at, NOW()),
               reviewed_by_email = $2,
               reviewed_at = NOW(),
               rejection_reason = $3
           WHERE id = $1
           RETURNING *`,
          [bindingId, adminEmail, reason],
        );
        updatedRow = {
          ...existing,
          ...rejectRes.rows[0],
        };
      }

      await client.query(
        `INSERT INTO platform_audit_logs (actor_email, action, target_entity, target_id, after_state, notes)
         VALUES ($1, $2, 'asset_device_bindings', $3, $4, $5)`,
        [
          adminEmail,
          dto.decision === 'APPROVE' ? 'APPROVE_DEVICE_BINDING' : 'REJECT_DEVICE_BINDING',
          bindingId,
          JSON.stringify({
            tenantId: existing.tenant_id,
            assetCode: existing.asset_code,
            deviceUniqueId,
            decision: dto.decision,
            rejectionReason: updatedRow.rejection_reason || null,
          }),
          `${dto.decision === 'APPROVE' ? 'Validation' : 'Rejet'} appairage ${deviceUniqueId} <-> ${existing.asset_code} (${existing.tenant_name})`,
        ],
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => null);
      throw err;
    } finally {
      client.release();
    }

    if (deviceUniqueId) {
      await this.telemetryStorage?.invalidateImeiCache(deviceUniqueId);
    }
    if (dto.decision === 'APPROVE') {
      void this.gatewaySync.pollFlespiTelemetryIfEnabled().catch(() => null);
    }

    return this.mapBindingRow(updatedRow);
  }
}
