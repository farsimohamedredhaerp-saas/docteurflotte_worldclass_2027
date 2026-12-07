import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RuntimeDbRoleStatus {
  roleName: string;
  isSuperuser: boolean;
  bypassRls: boolean;
}

/**
 * Exécute une opération dans le contexte RLS strict d'un tenant (`withTenantContext`).
 * Fail-closed en runtime réel : ne tolère le repli `query()` qu'en test unitaire Jest mocké.
 */
export async function runInTenantContext<T>(
  db: DatabaseService,
  tenantId: string,
  fn: (client: { query: PoolClient['query'] }) => Promise<T>,
): Promise<T> {
  if (typeof db.withTenantContext === 'function') {
    return db.withTenantContext(tenantId, fn);
  }
  if (process.env.JEST_WORKER_ID !== undefined && typeof db.query === 'function') {
    return fn({ query: ((...args: Parameters<PoolClient['query']>) => (db.query as (...a: unknown[]) => unknown)(...args)) as PoolClient['query'] });
  }
  throw new Error('withTenantContext est requis pour tout accès PostgreSQL scopé tenant.');
}

/**
 * Exécute une opération système contrôlée (`withSystemContext`, rôle non-tenant).
 * Fail-closed en runtime réel : ne tolère le repli `getPool().query()` / `query()` qu'en test Jest mocké.
 */
export async function runInSystemContext<T>(
  db: DatabaseService,
  fn: (client: { query: PoolClient['query'] }) => Promise<T>,
): Promise<T> {
  if (typeof db.withSystemContext === 'function') {
    return db.withSystemContext(fn);
  }
  if (process.env.JEST_WORKER_ID !== undefined) {
    const pool = typeof db.getPool === 'function' ? db.getPool() : null;
    if (pool && typeof pool.query === 'function') {
      return fn({ query: pool.query.bind(pool) as PoolClient['query'] });
    }
    if (typeof db.query === 'function') {
      return fn({ query: ((...args: Parameters<PoolClient['query']>) => (db.query as (...a: unknown[]) => unknown)(...args)) as PoolClient['query'] });
    }
  }
  throw new Error('withSystemContext est requis pour tout accès PostgreSQL système.');
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private pool: Pool | null = null;
  private resolvedRuntimeUrl: string | null = null;
  private runtimeRoleStatus: RuntimeDbRoleStatus | null = null;

  constructor(private readonly configService: ConfigService) {}

  private resolveConnectionString(): string {
    const directUrl = this.configService.get<string>('DATABASE_URL');
    if (directUrl) {
      return directUrl;
    }

    const host = this.configService.get<string>('DATABASE_HOST');
    const port = this.configService.get<string>('DATABASE_PORT') || '5432';
    const user = this.configService.get<string>('DATABASE_USER');
    const password = this.configService.get<string>('DATABASE_PASSWORD');
    const dbName = this.configService.get<string>('DATABASE_NAME');

    if (host && user && dbName) {
      const encodedPass = password ? `:${encodeURIComponent(password)}` : '';
      return `postgresql://${encodeURIComponent(user)}${encodedPass}@${host}:${port}/${encodeURIComponent(dbName)}`;
    }

    if (this.configService.get<string>('NODE_ENV') === 'production') {
      throw new Error(
        'FATAL: DATABASE_URL (ou DATABASE_HOST/DATABASE_USER/DATABASE_NAME) est obligatoire en production.',
      );
    }

    return 'postgresql://docteurflotte:docteurflotte_dev_password_local_only@localhost:5434/docteurflotte_dev';
  }

  private resolveMigrationConnectionString(): string {
    return (
      this.configService.get<string>('DATABASE_MIGRATION_URL')?.trim() ||
      this.resolveConnectionString()
    );
  }

  getRuntimeConnectionString(): string {
    if (this.resolvedRuntimeUrl) {
      return this.resolvedRuntimeUrl;
    }
    const explicitRuntime =
      this.configService.get<string>('DATABASE_RUNTIME_URL')?.trim() ||
      process.env.DATABASE_RUNTIME_URL?.trim();
    if (explicitRuntime) {
      return explicitRuntime;
    }
    return this.resolveConnectionString();
  }

  getRuntimeRoleStatus(): RuntimeDbRoleStatus | null {
    return this.runtimeRoleStatus;
  }

  private buildRuntimeUrlFromMigration(baseUrl: string, runtimeUser: string, runtimePassword: string): string {
    const parsed = new URL(baseUrl);
    parsed.username = runtimeUser;
    parsed.password = runtimePassword;
    return parsed.toString();
  }

  async onModuleInit(): Promise<void> {
    const migrationConnectionString = this.resolveMigrationConnectionString();
    const explicitRuntimeUrl =
      this.configService.get<string>('DATABASE_RUNTIME_URL')?.trim() ||
      process.env.DATABASE_RUNTIME_URL?.trim();
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';

    let derivedRuntimeUrl: string | null = explicitRuntimeUrl || null;

    // 1. Pool éphémère dédié aux migrations DDL uniquement (fermé immédiatement après)
    const migrationPool = new Pool({
      connectionString: migrationConnectionString,
      max: 2,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 3000,
    });

    try {
      const client = await migrationPool.connect();
      try {
        await this.runMigrations(client);

        if (!derivedRuntimeUrl) {
          const roleCheck = await client.query<{
            rolname: string;
            rolsuper: boolean;
            rolbypassrls: boolean;
          }>(
            `SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
          );
          const currentRole = roleCheck.rows[0];
          if (currentRole && (currentRole.rolsuper || currentRole.rolbypassrls)) {
            if (isProd) {
              throw new Error(
                `FATAL: Le rôle "${currentRole.rolname}" possède SUPERUSER/BYPASSRLS et DATABASE_RUNTIME_URL n'est pas configurée.`,
              );
            }
            const devRuntimePass =
              this.configService.get<string>('DATABASE_RUNTIME_PASSWORD')?.trim() ||
              crypto
                .createHmac('sha256', migrationConnectionString)
                .update('df_runtime_app_local_dev_v1')
                .digest('hex')
                .slice(0, 48);
            const escapedPass = devRuntimePass.replace(/'/g, "''");
            await client.query(
              `ALTER ROLE df_runtime_app WITH LOGIN PASSWORD '${escapedPass}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT`,
            );
            derivedRuntimeUrl = this.buildRuntimeUrlFromMigration(
              migrationConnectionString,
              'df_runtime_app',
              devRuntimePass,
            );
          } else {
            derivedRuntimeUrl = migrationConnectionString;
          }
        } else if (this.configService.get<string>('DATABASE_RUNTIME_PASSWORD')?.trim()) {
          const configuredPass = this.configService
            .get<string>('DATABASE_RUNTIME_PASSWORD')!
            .trim()
            .replace(/'/g, "''");
          await client.query(
            `ALTER ROLE df_runtime_app WITH LOGIN PASSWORD '${configuredPass}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT`,
          );
        }

        this.logger.log('Migrations multi-tenant & durcissement RLS Gate 0 exécutés.');
      } finally {
        client.release();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isProd && msg.startsWith('FATAL:')) {
        await migrationPool.end().catch(() => null);
        throw err;
      }
      this.logger.warn(
        `Initialisation automatique du schéma reportée (PostgreSQL non disponible ou erreur: ${msg})`,
      );
    } finally {
      await migrationPool.end().catch(() => null);
    }

    // 2. Pool runtime applicatif strictement non-superuser & NOBYPASSRLS
    this.resolvedRuntimeUrl = derivedRuntimeUrl || this.resolveConnectionString();
    process.env.DATABASE_RUNTIME_URL = this.resolvedRuntimeUrl;

    this.pool = new Pool({
      connectionString: this.resolvedRuntimeUrl,
      max: Number(this.configService.get<string>('DB_POOL_MAX') || 20),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 3000,
    });

    this.pool.on('error', (err: Error) => {
      this.logger.error(`Erreur inattendue sur un client inactif du pool PostgreSQL: ${err.message}`, err.stack);
    });

    try {
      const runtimeRes = await this.pool.query<{
        rolname: string;
        rolsuper: boolean;
        rolbypassrls: boolean;
      }>(`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`);
      const roleRow = runtimeRes.rows[0];
      if (roleRow) {
        this.runtimeRoleStatus = {
          roleName: roleRow.rolname,
          isSuperuser: Boolean(roleRow.rolsuper),
          bypassRls: Boolean(roleRow.rolbypassrls),
        };
        if (roleRow.rolsuper || roleRow.rolbypassrls) {
          const msg = `Rôle PostgreSQL runtime non conforme (${roleRow.rolname}: superuser=${roleRow.rolsuper}, bypassrls=${roleRow.rolbypassrls})`;
          if (isProd) {
            throw new Error(`FATAL: ${msg}`);
          }
          this.logger.error(msg);
        } else {
          this.logger.log(
            `Pool runtime PostgreSQL actif sous rôle restreint "${roleRow.rolname}" (rolsuper=false, rolbypassrls=false).`,
          );
        }
      }
    } catch (err: unknown) {
      if (isProd) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Vérification du rôle runtime PostgreSQL reportée: ${msg}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.logger.log('Pool de connexions PostgreSQL fermé.');
    }
  }

  getPool(): Pool | null {
    return this.pool;
  }

  /**
   * Exécute une série de requêtes dans une transaction isolée avec RLS
   * en fixant strictement `SET LOCAL app.current_tenant_id` et `SET LOCAL ROLE df_tenant_role`.
   */
  async withTenantContext<T>(tenantId: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
    if (!tenantId || !UUID_REGEX.test(tenantId.trim())) {
      throw new BadRequestException('Contexte tenant UUID valide obligatoire.');
    }
    if (!this.pool) {
      throw new Error('Base de données non disponible.');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE df_tenant_role');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'false']);
      await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId.trim()]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Exécute une requête système contrôlée (Authentification, Control Plane SuperAdmin, Résolution IMEI)
   * compatible avec les bases PostgreSQL managées Cloud (RDS, Cloud SQL, Supabase) sans privilège SUPERUSER.
   */
  async withSystemContext<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    if (!this.pool) {
      throw new Error('Base de données non disponible.');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.system_context', 'true']);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Exécute une requête protégée dans le contexte RLS étanche d'un tenant.
   */
  async queryInTenant<R extends QueryResultRow = QueryResultRow>(
    tenantId: string,
    sql: string,
    params: (string | number | boolean | Date | null | undefined)[] = [],
  ): Promise<QueryResult<R>> {
    return this.withTenantContext(tenantId, (client) => client.query<R>(sql, params));
  }

  /**
   * Exécute une requête administrative ou de découverte hors contexte tenant restreint.
   */
  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: (string | number | boolean | Date | null | undefined)[],
  ): Promise<QueryResult<R>> {
    if (!this.pool) {
      throw new Error('Base de données non disponible.');
    }
    return this.pool.query<R>(text, params);
  }

  private async runMigrations(client: PoolClient): Promise<void> {
    const defaultApprovalThreshold = 100 * 1000;
    const defaultEconomicRatesJson = JSON.stringify({
      hourlyLaborRate: 1500,
      approvalExpenseThreshold: defaultApprovalThreshold,
      inactionRiskMultiplier: 3.5,
      referenceFuelPricePerLiter: 29.0,
      towingBaseRateTellDzd: 35000,
      towingSurchargeSaharaDzd: 75000,
      dailyImmobilizationCostDzd: 25000,
    });

    await client.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

      -- Table principale des Tenants
      CREATE TABLE IF NOT EXISTS tenants (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100) NOT NULL UNIQUE,
        activity_pack VARCHAR(50) NOT NULL DEFAULT 'TRANSPORT',
        country_code VARCHAR(10) NOT NULL DEFAULT 'DZ',
        currency VARCHAR(10) NOT NULL DEFAULT 'DZD',
        data_origin VARCHAR(50) NOT NULL DEFAULT 'DEMO',
        status VARCHAR(50) NOT NULL DEFAULT 'PENDING_SETUP',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Table des Utilisateurs
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        email VARCHAR(255) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'TENANT_ADMIN',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        preferred_locale VARCHAR(10) NOT NULL DEFAULT 'fr',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tenant_user_email UNIQUE (tenant_id, email)
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_locale VARCHAR(10) NOT NULL DEFAULT 'fr';

      CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON users(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

      -- Table des Paramètres Tenant & Setup Initial
      CREATE TABLE IF NOT EXISTS tenant_settings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
        activity_pack VARCHAR(50) NOT NULL DEFAULT 'TRANSPORT',
        measurement_system VARCHAR(20) NOT NULL DEFAULT 'METRIC',
        currency VARCHAR(10) NOT NULL DEFAULT 'DZD',
        alert_thresholds JSONB NOT NULL DEFAULT '{"maintenanceWarningKm": 1000, "maintenanceWarningHours": 50, "inspectionDaysNotice": 15}'::jsonb,
        is_setup_completed BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_tenant_settings_tenant_id ON tenant_settings(tenant_id);

      ALTER TABLE tenant_settings ADD COLUMN IF NOT EXISTS branding JSONB NOT NULL DEFAULT '{"timezone": "Africa/Algiers", "dateFormat": "DD/MM/YYYY"}'::jsonb;
      ALTER TABLE tenant_settings ADD COLUMN IF NOT EXISTS economic_rates JSONB NOT NULL DEFAULT '${defaultEconomicRatesJson}'::jsonb;
      ALTER TABLE tenant_settings ADD COLUMN IF NOT EXISTS notification_preferences JSONB NOT NULL DEFAULT '{"emailNotifications": true, "inAppAlerts": true, "notifyOnCriticalOverdue": true, "notifyOnExpenseExceeded": true}'::jsonb;

      -- Table des Actifs Opérationnels (Gate 2)
      CREATE TABLE IF NOT EXISTS assets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        code VARCHAR(100) NOT NULL,
        category VARCHAR(50) NOT NULL,
        brand VARCHAR(100),
        model VARCHAR(100),
        year INT,
        status VARCHAR(50) NOT NULL DEFAULT 'OPERATIONAL',
        data_origin VARCHAR(50) NOT NULL DEFAULT 'USER_ENTRY',
        primary_meter_type VARCHAR(50) NOT NULL DEFAULT 'ODOMETER_KM',
        current_meter_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
        maintenance_interval_value NUMERIC(12, 2),
        next_maintenance_meter_value NUMERIC(12, 2),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tenant_asset_code UNIQUE (tenant_id, code)
      );

      CREATE INDEX IF NOT EXISTS idx_assets_tenant_id ON assets(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_assets_category ON assets(category);
      CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);

      ALTER TABLE assets ADD COLUMN IF NOT EXISTS vhi_score NUMERIC(5, 2) DEFAULT 100.0;
      ALTER TABLE assets ADD COLUMN IF NOT EXISTS vhi_status VARCHAR(50) DEFAULT 'OPTIMAL';
      ALTER TABLE assets ADD COLUMN IF NOT EXISTS bottleneck_component VARCHAR(50) DEFAULT 'cylinderHead';
      ALTER TABLE assets ADD COLUMN IF NOT EXISTS physics_state JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE assets ADD COLUMN IF NOT EXISTS last_physics_update TIMESTAMPTZ;

      -- Table des Relevés Métrologiques & Compteurs (Gate 2)
      CREATE TABLE IF NOT EXISTS meter_readings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
        meter_type VARCHAR(50) NOT NULL,
        value NUMERIC(12, 2) NOT NULL,
        source VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
        is_validated BOOLEAN NOT NULL DEFAULT TRUE,
        validation_error TEXT,
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_meter_readings_tenant_id ON meter_readings(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_meter_readings_asset_id ON meter_readings(asset_id);

      -- Table des Ordres de Travail & Maintenance (Gate 2)
      CREATE TABLE IF NOT EXISTS work_orders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        priority VARCHAR(50) NOT NULL DEFAULT 'MEDIUM',
        status VARCHAR(50) NOT NULL DEFAULT 'SCHEDULED',
        trigger_meter_value NUMERIC(12, 2),
        estimated_labor_hours NUMERIC(6, 2) DEFAULT 0,
        actual_labor_hours NUMERIC(6, 2) DEFAULT 0,
        hourly_rate_applied NUMERIC(10, 2) DEFAULT 0,
        labor_cost NUMERIC(12, 2) DEFAULT 0,
        parts_cost NUMERIC(12, 2) DEFAULT 0,
        total_cost NUMERIC(12, 2) DEFAULT 0,
        downtime_hours NUMERIC(8, 2) DEFAULT 0,
        assigned_to VARCHAR(150),
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_work_orders_tenant_id ON work_orders(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_work_orders_asset_id ON work_orders(asset_id);
      CREATE INDEX IF NOT EXISTS idx_work_orders_status ON work_orders(status);

      -- Table des Boîtiers Télématiques / Dispositifs GPS (Gate 3)
      CREATE TABLE IF NOT EXISTS telematics_devices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        traccar_id INT,
        unique_id VARCHAR(100) NOT NULL,
        name VARCHAR(255) NOT NULL,
        model VARCHAR(100),
        status VARCHAR(50) NOT NULL DEFAULT 'ONLINE',
        last_update TIMESTAMPTZ,
        attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tenant_device_unique_id UNIQUE (tenant_id, unique_id)
      );

      CREATE INDEX IF NOT EXISTS idx_telematics_devices_tenant_id ON telematics_devices(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_telematics_devices_unique_id ON telematics_devices(unique_id);
      ALTER TABLE telematics_devices ADD COLUMN IF NOT EXISTS hardware_imei VARCHAR(100);
      ALTER TABLE telematics_devices ADD COLUMN IF NOT EXISTS assigned_by_email VARCHAR(255);
      ALTER TABLE telematics_devices ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ DEFAULT NOW();
      CREATE UNIQUE INDEX IF NOT EXISTS uq_global_telematics_device_unique_id ON telematics_devices(unique_id);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_global_telematics_hardware_imei ON telematics_devices(hardware_imei) WHERE hardware_imei IS NOT NULL AND hardware_imei <> '';

      -- Table d'Appairage Horodaté Actif-Boîtier (Gate 3 + Gouvernance Réglementaire DZ)
      CREATE TABLE IF NOT EXISTS asset_device_bindings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
        device_id UUID NOT NULL REFERENCES telematics_devices(id) ON DELETE CASCADE,
        bound_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        unbound_at TIMESTAMPTZ,
        is_active BOOLEAN NOT NULL DEFAULT FALSE,
        approval_status VARCHAR(40) NOT NULL DEFAULT 'PENDING_ADMIN_APPROVAL',
        requested_by_email VARCHAR(255),
        reviewed_by_email VARCHAR(255),
        reviewed_at TIMESTAMPTZ,
        rejection_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE asset_device_bindings ADD COLUMN IF NOT EXISTS approval_status VARCHAR(40) NOT NULL DEFAULT 'PENDING_ADMIN_APPROVAL';
      ALTER TABLE asset_device_bindings ADD COLUMN IF NOT EXISTS requested_by_email VARCHAR(255);
      ALTER TABLE asset_device_bindings ADD COLUMN IF NOT EXISTS reviewed_by_email VARCHAR(255);
      ALTER TABLE asset_device_bindings ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
      ALTER TABLE asset_device_bindings ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
      ALTER TABLE asset_device_bindings ALTER COLUMN is_active SET DEFAULT FALSE;

      -- Rétro-compatibilité : marquer les anciennes liaisons actives et historiques clôturées pré-migration comme approuvées
      UPDATE asset_device_bindings
      SET approval_status = 'APPROVED',
          reviewed_by_email = COALESCE(reviewed_by_email, 'system-migration@docteurflotte.dz'),
          reviewed_at = COALESCE(reviewed_at, bound_at)
      WHERE is_active = TRUE
        AND approval_status = 'PENDING_ADMIN_APPROVAL'
        AND reviewed_at IS NULL;

      UPDATE asset_device_bindings
      SET approval_status = 'APPROVED',
          reviewed_by_email = COALESCE(reviewed_by_email, 'system-migration@docteurflotte.dz'),
          reviewed_at = COALESCE(reviewed_at, unbound_at, bound_at)
      WHERE is_active = FALSE
        AND unbound_at IS NOT NULL
        AND approval_status = 'PENDING_ADMIN_APPROVAL'
        AND reviewed_at IS NULL;

      CREATE INDEX IF NOT EXISTS idx_asset_device_bindings_tenant_id ON asset_device_bindings(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_asset_device_bindings_asset_id ON asset_device_bindings(asset_id);
      CREATE INDEX IF NOT EXISTS idx_asset_device_bindings_device_id ON asset_device_bindings(device_id);
      CREATE INDEX IF NOT EXISTS idx_asset_device_bindings_active ON asset_device_bindings(tenant_id, is_active);
      CREATE INDEX IF NOT EXISTS idx_asset_device_bindings_approval_status ON asset_device_bindings(approval_status, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_active_binding_per_device ON asset_device_bindings(device_id) WHERE is_active = TRUE;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_active_binding_per_asset ON asset_device_bindings(asset_id) WHERE is_active = TRUE;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_pending_binding_per_device ON asset_device_bindings(device_id) WHERE approval_status = 'PENDING_ADMIN_APPROVAL';
      CREATE UNIQUE INDEX IF NOT EXISTS uq_pending_binding_per_asset ON asset_device_bindings(asset_id) WHERE approval_status = 'PENDING_ADMIN_APPROVAL';

      -- Trigger d'invariant strict DEVICE -> ASSET -> TENANT & Validation Admin SaaS obligatoire
      CREATE OR REPLACE FUNCTION fn_enforce_asset_device_binding_governance()
      RETURNS TRIGGER AS $bind$
      DECLARE
        v_asset_tenant UUID;
        v_device_tenant UUID;
      BEGIN
        SELECT tenant_id INTO v_asset_tenant FROM assets WHERE id = NEW.asset_id;
        IF v_asset_tenant IS NULL OR v_asset_tenant <> NEW.tenant_id THEN
          RAISE EXCEPTION 'SECURITY_VIOLATION: L''actif % n''appartient pas au tenant %.', NEW.asset_id, NEW.tenant_id;
        END IF;

        SELECT tenant_id INTO v_device_tenant FROM telematics_devices WHERE id = NEW.device_id;
        IF v_device_tenant IS NULL OR v_device_tenant <> NEW.tenant_id THEN
          RAISE EXCEPTION 'SECURITY_VIOLATION: Le boîtier % n''appartient pas au tenant %.', NEW.device_id, NEW.tenant_id;
        END IF;

        IF NEW.is_active = TRUE AND COALESCE(NEW.approval_status, 'PENDING_ADMIN_APPROVAL') <> 'APPROVED' THEN
          RAISE EXCEPTION 'REGULATORY_VIOLATION: Un appairage ne peut pas être activé sans validation Admin SaaS (statut=%).', NEW.approval_status;
        END IF;

        RETURN NEW;
      END;
      $bind$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_enforce_asset_device_binding_governance ON asset_device_bindings;
      CREATE TRIGGER trg_enforce_asset_device_binding_governance
        BEFORE INSERT OR UPDATE ON asset_device_bindings
        FOR EACH ROW
        EXECUTE FUNCTION fn_enforce_asset_device_binding_governance();

      -- Table des Positions Télématiques Idempotentes (Gate 3)
      CREATE TABLE IF NOT EXISTS telematics_positions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        traccar_position_id VARCHAR(100) NOT NULL,
        device_id UUID NOT NULL REFERENCES telematics_devices(id) ON DELETE CASCADE,
        asset_id UUID REFERENCES assets(id) ON DELETE SET NULL,
        latitude NUMERIC(10, 7) NOT NULL,
        longitude NUMERIC(10, 7) NOT NULL,
        speed NUMERIC(8, 2) NOT NULL DEFAULT 0,
        altitude NUMERIC(8, 2),
        course NUMERIC(6, 2),
        ignition BOOLEAN NOT NULL DEFAULT FALSE,
        odometer_km NUMERIC(12, 2),
        engine_hours NUMERIC(12, 2),
        recorded_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
        CONSTRAINT uq_tenant_traccar_position_id UNIQUE (tenant_id, traccar_position_id)
      );

      CREATE INDEX IF NOT EXISTS idx_telematics_positions_tenant_id ON telematics_positions(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_telematics_positions_device_id ON telematics_positions(device_id);
      CREATE INDEX IF NOT EXISTS idx_telematics_positions_recorded_at ON telematics_positions(recorded_at);
      CREATE INDEX IF NOT EXISTS idx_telematics_positions_asset_recorded ON telematics_positions(asset_id, recorded_at DESC);
      CREATE INDEX IF NOT EXISTS idx_telematics_positions_tenant_asset_recorded ON telematics_positions(tenant_id, asset_id, recorded_at DESC);

      -- Table des Arbitrages & Décisions Explicables (Gate 4)
      CREATE TABLE IF NOT EXISTS decision_recommendations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
        rule_id VARCHAR(100) NOT NULL,
        rule_version VARCHAR(20) NOT NULL DEFAULT '1.0',
        urgency VARCHAR(50) NOT NULL DEFAULT 'warning',
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        estimated_action_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
        cost_inaction_risk NUMERIC(12, 2) NOT NULL DEFAULT 0,
        net_expected_savings NUMERIC(12, 2) NOT NULL DEFAULT 0,
        confidence_score NUMERIC(5, 2) NOT NULL DEFAULT 95,
        explanation_dossier JSONB NOT NULL DEFAULT '{}'::jsonb,
        status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
        resolved_work_order_id UUID REFERENCES work_orders(id) ON DELETE SET NULL,
        data_origin VARCHAR(50) NOT NULL DEFAULT 'ESTIMATED',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_decision_recommendations_tenant_id ON decision_recommendations(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_decision_recommendations_asset_id ON decision_recommendations(asset_id);
      CREATE INDEX IF NOT EXISTS idx_decision_recommendations_status ON decision_recommendations(status);

      -- Table des Budgets Prévisionnels de Maintenance (Gate 4)
      CREATE TABLE IF NOT EXISTS maintenance_budgets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        period_year INT NOT NULL,
        period_month INT,
        budget_amount NUMERIC(14, 2) NOT NULL,
        allocated_category VARCHAR(50) NOT NULL DEFAULT 'GLOBAL',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_maintenance_budgets_tenant_period ON maintenance_budgets(tenant_id, period_year);

      -- Table des Gabarits Constructeurs OEM RMI (Référentiel global partagé)
      CREATE TABLE IF NOT EXISTS oem_maintenance_templates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        wmi_prefix VARCHAR(10) NOT NULL,
        make VARCHAR(100) NOT NULL,
        model VARCHAR(100) NOT NULL,
        engine_code VARCHAR(100) NOT NULL,
        asset_category VARCHAR(50) NOT NULL,
        fuel_type VARCHAR(50) NOT NULL DEFAULT 'DIESEL',
        ref_consumption_l_100km NUMERIC(6, 2) NOT NULL DEFAULT 0,
        ref_consumption_l_hour NUMERIC(6, 2) NOT NULL DEFAULT 0,
        oil_capacity_liters NUMERIC(6, 2) NOT NULL DEFAULT 0,
        oil_norm_spec VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_oem_template_make_model_engine UNIQUE (make, model, engine_code)
      );

      CREATE INDEX IF NOT EXISTS idx_oem_templates_wmi ON oem_maintenance_templates(wmi_prefix);
      CREATE INDEX IF NOT EXISTS idx_oem_templates_make_model ON oem_maintenance_templates(make, model);

      -- Table des Opérations de Maintenance Constructeurs (Normal & Sévère)
      CREATE TABLE IF NOT EXISTS oem_maintenance_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        template_id UUID NOT NULL REFERENCES oem_maintenance_templates(id) ON DELETE CASCADE,
        task_code VARCHAR(100) NOT NULL,
        task_name VARCHAR(255) NOT NULL,
        subsystem VARCHAR(50) NOT NULL,
        normal_interval_km INT,
        normal_interval_months INT,
        normal_interval_engine_hours INT,
        severe_interval_km INT,
        severe_interval_months INT,
        severe_interval_engine_hours INT,
        standard_labor_minutes INT DEFAULT 60,
        criticality_weight NUMERIC(4, 2) DEFAULT 1.0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_oem_template_task_code UNIQUE (template_id, task_code)
      );

      CREATE INDEX IF NOT EXISTS idx_oem_tasks_template_id ON oem_maintenance_tasks(template_id);
      CREATE INDEX IF NOT EXISTS idx_oem_tasks_task_code ON oem_maintenance_tasks(task_code);

      -- Table des Véhicules d'exploitation (Supporte Mode 0, 1 et 2)
      CREATE TABLE IF NOT EXISTS vehicles (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        oem_template_id UUID REFERENCES oem_maintenance_templates(id) ON DELETE SET NULL,
        vin VARCHAR(50),
        device_imei VARCHAR(64),
        registration_plate VARCHAR(50) NOT NULL,
        telemetry_mode VARCHAR(50) NOT NULL DEFAULT 'MODE_0_NO_BOX',
        ingestion_provider VARCHAR(50) NOT NULL DEFAULT 'NONE',
        operating_climate_zone VARCHAR(50) NOT NULL DEFAULT 'TELL_URBAN',
        current_odometer_km NUMERIC(12, 2) NOT NULL DEFAULT 0,
        current_engine_hours NUMERIC(12, 2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tenant_vehicle_plate UNIQUE (tenant_id, registration_plate)
      );

      ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS device_imei VARCHAR(64);
      CREATE INDEX IF NOT EXISTS idx_vehicles_tenant_id ON vehicles(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_vehicles_oem_template_id ON vehicles(oem_template_id);
      CREATE INDEX IF NOT EXISTS idx_vehicles_vin ON vehicles(vin);
      CREATE INDEX IF NOT EXISTS idx_vehicles_device_imei ON vehicles(device_imei);

      -- Table des Échéanciers Prédictifs de Maintenance par Véhicule
      CREATE TABLE IF NOT EXISTS vehicle_maintenance_schedules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
        oem_task_id UUID NOT NULL REFERENCES oem_maintenance_tasks(id) ON DELETE CASCADE,
        last_performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_performed_km NUMERIC(12, 2) NOT NULL DEFAULT 0,
        last_performed_engine_hours NUMERIC(12, 2) NOT NULL DEFAULT 0,
        effective_interval_km INT,
        effective_interval_hours INT,
        effective_interval_days INT,
        wear_ratio_pct NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
        predicted_rul_days INT,
        predicted_rul_km INT,
        status VARCHAR(50) NOT NULL DEFAULT 'OK',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_vehicle_oem_schedule UNIQUE (vehicle_id, oem_task_id)
      );

      CREATE INDEX IF NOT EXISTS idx_schedules_vehicle_id ON vehicle_maintenance_schedules(vehicle_id);
      CREATE INDEX IF NOT EXISTS idx_schedules_status ON vehicle_maintenance_schedules(status);

      -- Activation et imposition stricte de Row-Level Security (RLS)
      ALTER TABLE users ENABLE ROW LEVEL SECURITY;
      ALTER TABLE users FORCE ROW LEVEL SECURITY;
      ALTER TABLE tenant_settings ENABLE ROW LEVEL SECURITY;
      ALTER TABLE tenant_settings FORCE ROW LEVEL SECURITY;
      ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
      ALTER TABLE assets FORCE ROW LEVEL SECURITY;
      ALTER TABLE meter_readings ENABLE ROW LEVEL SECURITY;
      ALTER TABLE meter_readings FORCE ROW LEVEL SECURITY;
      ALTER TABLE work_orders ENABLE ROW LEVEL SECURITY;
      ALTER TABLE work_orders FORCE ROW LEVEL SECURITY;
      ALTER TABLE telematics_devices ENABLE ROW LEVEL SECURITY;
      ALTER TABLE telematics_devices FORCE ROW LEVEL SECURITY;
      ALTER TABLE asset_device_bindings ENABLE ROW LEVEL SECURITY;
      ALTER TABLE asset_device_bindings FORCE ROW LEVEL SECURITY;
      ALTER TABLE telematics_positions ENABLE ROW LEVEL SECURITY;
      ALTER TABLE telematics_positions FORCE ROW LEVEL SECURITY;
      ALTER TABLE decision_recommendations ENABLE ROW LEVEL SECURITY;
      ALTER TABLE decision_recommendations FORCE ROW LEVEL SECURITY;
      ALTER TABLE maintenance_budgets ENABLE ROW LEVEL SECURITY;
      ALTER TABLE maintenance_budgets FORCE ROW LEVEL SECURITY;
      ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
      ALTER TABLE vehicles FORCE ROW LEVEL SECURITY;
      ALTER TABLE vehicle_maintenance_schedules ENABLE ROW LEVEL SECURITY;
      ALTER TABLE vehicle_maintenance_schedules FORCE ROW LEVEL SECURITY;

      -- Mise à niveau dynamique des tarifs ENACTA pour configuration SuperAdmin (Zéro Hardcoding)
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'platform_regulatory_enacta_rules') THEN
          ALTER TABLE platform_regulatory_enacta_rules
            ADD COLUMN IF NOT EXISTS tariff_base_ht_dzd NUMERIC(10, 2) NOT NULL DEFAULT 2450.00,
            ADD COLUMN IF NOT EXISTS tva_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 19.00,
            ADD COLUMN IF NOT EXISTS tariff_total_ttc_dzd NUMERIC(10, 2) NOT NULL DEFAULT 2915.50,
            ADD COLUMN IF NOT EXISTS internal_tco_provision_dzd NUMERIC(10, 2) NOT NULL DEFAULT 8500.00;
        END IF;
      END $$;

      -- Création des politiques RLS Fail-Closed compatibles Cloud Managé (RDS / Cloud SQL / Supabase)
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'users' AND policyname = 'tenant_isolation_users'
        ) THEN
          CREATE POLICY tenant_isolation_users ON users
            USING (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            )
            WITH CHECK (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            );
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'tenant_settings' AND policyname = 'tenant_isolation_settings'
        ) THEN
          CREATE POLICY tenant_isolation_settings ON tenant_settings
            USING (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            )
            WITH CHECK (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            );
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'assets' AND policyname = 'tenant_isolation_assets'
        ) THEN
          CREATE POLICY tenant_isolation_assets ON assets
            USING (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            )
            WITH CHECK (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            );
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'meter_readings' AND policyname = 'tenant_isolation_meter_readings'
        ) THEN
          CREATE POLICY tenant_isolation_meter_readings ON meter_readings
            USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'work_orders' AND policyname = 'tenant_isolation_work_orders'
        ) THEN
          CREATE POLICY tenant_isolation_work_orders ON work_orders
            USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'telematics_devices' AND policyname = 'tenant_isolation_telematics_devices'
        ) THEN
          CREATE POLICY tenant_isolation_telematics_devices ON telematics_devices
            USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'asset_device_bindings' AND policyname = 'tenant_isolation_asset_device_bindings'
        ) THEN
          CREATE POLICY tenant_isolation_asset_device_bindings ON asset_device_bindings
            USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'telematics_positions' AND policyname = 'tenant_isolation_telematics_positions'
        ) THEN
          CREATE POLICY tenant_isolation_telematics_positions ON telematics_positions
            USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'decision_recommendations' AND policyname = 'tenant_isolation_decisions'
        ) THEN
          CREATE POLICY tenant_isolation_decisions ON decision_recommendations
            USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'maintenance_budgets' AND policyname = 'tenant_isolation_maintenance_budgets'
        ) THEN
          CREATE POLICY tenant_isolation_maintenance_budgets ON maintenance_budgets
            USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'vehicles' AND policyname = 'tenant_isolation_vehicles'
        ) THEN
          CREATE POLICY tenant_isolation_vehicles ON vehicles
            USING (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            )
            WITH CHECK (
              tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              OR (current_user <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
            );
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'vehicle_maintenance_schedules' AND policyname = 'tenant_isolation_vehicle_schedules'
        ) THEN
          CREATE POLICY tenant_isolation_vehicle_schedules ON vehicle_maintenance_schedules
            USING (
              vehicle_id IN (
                SELECT id FROM vehicles
                WHERE tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
              )
            );
        END IF;
      END $$;

      -- Création du rôle applicatif non-superuser pour l'imposition RLS
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'df_tenant_role') THEN
          CREATE ROLE df_tenant_role WITH NOINHERIT NOBYPASSRLS;
        END IF;
        GRANT USAGE ON SCHEMA public TO df_tenant_role;
        GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO df_tenant_role;
        GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO df_tenant_role;
      END $$;

      -- Fonction stockée d'initialisation automatique d'échéancier constructeur par véhicule
      CREATE OR REPLACE FUNCTION fn_bootstrap_vehicle_oem_schedule(p_vehicle_id UUID)
      RETURNS INTEGER AS $fn$
      DECLARE
          v_vehicle RECORD;
          v_task RECORD;
          v_use_severe BOOLEAN;
          v_eff_km INTEGER;
          v_eff_hours INTEGER;
          v_eff_days INTEGER;
          v_inserted_count INTEGER := 0;
      BEGIN
          SELECT * INTO v_vehicle FROM vehicles WHERE id = p_vehicle_id;
          IF NOT FOUND OR v_vehicle.oem_template_id IS NULL THEN
              RETURN 0;
          END IF;

          v_use_severe := (v_vehicle.operating_climate_zone IN ('TELL_URBAN', 'SAHARA_SOUTH'));

          FOR v_task IN
              SELECT * FROM oem_maintenance_tasks WHERE template_id = v_vehicle.oem_template_id
          LOOP
              IF v_use_severe THEN
                  v_eff_km := v_task.severe_interval_km;
                  v_eff_hours := v_task.severe_interval_engine_hours;
                  v_eff_days := v_task.severe_interval_months * 30;
              ELSE
                  v_eff_km := v_task.normal_interval_km;
                  v_eff_hours := v_task.normal_interval_engine_hours;
                  v_eff_days := v_task.normal_interval_months * 30;
              END IF;

              INSERT INTO vehicle_maintenance_schedules (
                  vehicle_id, oem_task_id,
                  last_performed_at, last_performed_km, last_performed_engine_hours,
                  effective_interval_km, effective_interval_hours, effective_interval_days,
                  wear_ratio_pct, predicted_rul_days, predicted_rul_km, status
              ) VALUES (
                  v_vehicle.id, v_task.id,
                  NOW(), v_vehicle.current_odometer_km, v_vehicle.current_engine_hours,
                  v_eff_km, v_eff_hours, v_eff_days,
                  0.00, v_eff_days, v_eff_km, 'OK'
              )
              ON CONFLICT DO NOTHING;

              v_inserted_count := v_inserted_count + 1;
          END LOOP;

          RETURN v_inserted_count;
      END;
      $fn$ LANGUAGE plpgsql;
    `);

    // Exécution idempotente des fichiers de migrations additionnels (Control Plane & TimescaleDB)
    const migrationsDirs = [
      path.resolve(process.cwd(), 'database', 'migrations'),
      path.resolve(process.cwd(), '..', '..', 'database', 'migrations'),
    ];
    for (const dir of migrationsDirs) {
      if (fs.existsSync(dir)) {
        const files = fs
          .readdirSync(dir)
          .filter((f) => f.endsWith('.sql') && !f.toLowerCase().includes('rollback'))
          .sort();
        const idempotentPgCodes = new Set(['42P07', '42710', '42701', '42P16', '23505']);
        for (const file of files) {
          try {
            const sql = fs.readFileSync(path.join(dir, file), 'utf8');
            await client.query(sql);
          } catch (migErr: unknown) {
            const pgCode = (migErr as { code?: string })?.code;
            const msg = migErr instanceof Error ? migErr.message : String(migErr);
            if (pgCode && idempotentPgCodes.has(pgCode)) {
              this.logger.debug(`Migration ${file} déjà appliquée (${pgCode}): ${msg}`);
              continue;
            }
            this.logger.error(`Échec critique de la migration ${file}: ${msg}`);
            throw migErr;
          }
        }
        break;
      }
    }
  }
}
