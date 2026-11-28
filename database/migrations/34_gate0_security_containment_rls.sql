-- =============================================================================
-- Migration 34 : Gate 0 — Security Containment, Role Separation & Hardened RLS
-- =============================================================================
-- 1. Séparation stricte des privilèges :
--    - Rôle de migration (docteurflotte / DBA) : DDL uniquement au démarrage/migration.
--    - Rôle runtime applicatif (df_runtime_app) : NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT.
--    - Rôle d'isolation locataire (df_tenant_role) : NOINHERIT NOBYPASSRLS, activé via SET LOCAL ROLE dans withTenantContext().
-- 2. FORCE ROW LEVEL SECURITY sur 100% des tables contenant tenant_id.
-- 3. Durcissement des politiques RLS (interdiction absolue du spoofing app.system_context sous df_tenant_role).
-- 4. Colonnes d'audit Requester / Approver / Executor (SoD) sur decision_recommendations.
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'df_tenant_role') THEN
    CREATE ROLE df_tenant_role WITH NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  ELSE
    ALTER ROLE df_tenant_role WITH NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'df_runtime_app') THEN
    CREATE ROLE df_runtime_app WITH LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  ELSE
    ALTER ROLE df_runtime_app WITH LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END $$;

GRANT df_tenant_role TO df_runtime_app;

-- Révocation de la création d'objets DDL sur public pour les rôles runtime
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM df_tenant_role;
REVOKE CREATE ON SCHEMA public FROM df_runtime_app;

GRANT USAGE ON SCHEMA public TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO df_tenant_role, df_runtime_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO df_tenant_role, df_runtime_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO df_tenant_role, df_runtime_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO df_tenant_role, df_runtime_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO df_tenant_role, df_runtime_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO df_tenant_role, df_runtime_app;

-- Activation & FORCE ROW LEVEL SECURITY sur 100% des tables tenant-scoped
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT DISTINCT c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN information_schema.columns col
      ON col.table_schema = 'public'
     AND col.table_name = c.relname
     AND col.column_name = 'tenant_id'
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', rec.table_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', rec.table_name);
  END LOOP;
END $$;

-- Durcissement explicite des politiques utilisant app.system_context ou accédées via withSystemContext()
-- Règle invariante : CURRENT_USER <> 'df_tenant_role' obligatoire pour app.system_context = 'true'
DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
  sys_tables TEXT[] := ARRAY[
    'users',
    'tenant_settings',
    'assets',
    'vehicles',
    'telematics_devices',
    'asset_device_bindings',
    'telematics_positions',
    'telemetry_events',
    'telemetry_ingestion_receipts',
    'auth_refresh_tokens',
    'password_reset_tokens',
    'storage_objects',
    'engine_rules_audit_ledger',
    'work_orders',
    'decision_recommendations'
  ];
  pol_names TEXT[] := ARRAY[
    'tenant_isolation_users',
    'tenant_isolation_settings',
    'tenant_isolation_assets',
    'tenant_isolation_vehicles',
    'tenant_isolation_telematics_devices',
    'tenant_isolation_asset_device_bindings',
    'tenant_isolation_telematics_positions',
    'tenant_isolation_telemetry_events',
    'tenant_isolation_telemetry_ingestion_receipts',
    'tenant_isolation_auth_refresh_tokens',
    'tenant_isolation_password_reset_tokens',
    'tenant_isolation_storage_objects',
    'tenant_isolation_engine_rules_audit_ledger',
    'tenant_isolation_work_orders',
    'tenant_isolation_decisions'
  ];
  i INTEGER;
BEGIN
  FOR i IN 1..array_length(sys_tables, 1) LOOP
    tbl := sys_tables[i];
    pol := pol_names[i];
    IF EXISTS (
      SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol, tbl);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I
         USING (
           tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
           OR (CURRENT_USER <> ''df_tenant_role'' AND current_setting(''app.system_context'', true) = ''true'')
         )
         WITH CHECK (
           tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
           OR (CURRENT_USER <> ''df_tenant_role'' AND current_setting(''app.system_context'', true) = ''true'')
         )',
        pol,
        tbl
      );
    END IF;
  END LOOP;

  -- Durcissement explicite des politiques globales+tenant ou is_platform_admin
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'sovereign_knowledge_vault') THEN
    DROP POLICY IF EXISTS tenant_or_universal_isolation_skv ON public.sovereign_knowledge_vault;
    CREATE POLICY tenant_or_universal_isolation_skv ON public.sovereign_knowledge_vault
      USING (
        tenant_id IS NULL
        OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        OR (CURRENT_USER <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
      )
      WITH CHECK (
        (tenant_id IS NOT NULL AND tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
        OR (CURRENT_USER <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'tenant_subscriptions') THEN
    DROP POLICY IF EXISTS tenant_subscriptions_isolation_policy ON public.tenant_subscriptions;
    CREATE POLICY tenant_subscriptions_isolation_policy ON public.tenant_subscriptions
      USING (
        tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        OR (
          CURRENT_USER <> 'df_tenant_role'
          AND (
            current_setting('app.system_context', true) = 'true'
            OR current_setting('app.is_platform_admin', true) = 'true'
          )
        )
      )
      WITH CHECK (
        tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        OR (
          CURRENT_USER <> 'df_tenant_role'
          AND (
            current_setting('app.system_context', true) = 'true'
            OR current_setting('app.is_platform_admin', true) = 'true'
          )
        )
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'tenant_subscription_invoices') THEN
    DROP POLICY IF EXISTS tenant_subscription_invoices_isolation_policy ON public.tenant_subscription_invoices;
    CREATE POLICY tenant_subscription_invoices_isolation_policy ON public.tenant_subscription_invoices
      USING (
        tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        OR (
          CURRENT_USER <> 'df_tenant_role'
          AND (
            current_setting('app.system_context', true) = 'true'
            OR current_setting('app.is_platform_admin', true) = 'true'
          )
        )
      )
      WITH CHECK (
        tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        OR (
          CURRENT_USER <> 'df_tenant_role'
          AND (
            current_setting('app.system_context', true) = 'true'
            OR current_setting('app.is_platform_admin', true) = 'true'
          )
        )
      );
  END IF;
END $$;

-- Colonnes Requester / Approver / Executor (Séparation des tâches - Gate 0)
ALTER TABLE IF EXISTS decision_recommendations
  ADD COLUMN IF NOT EXISTS requested_by_user_id UUID,
  ADD COLUMN IF NOT EXISTS requested_by_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS approved_by_user_id UUID,
  ADD COLUMN IF NOT EXISTS approved_by_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS executed_by_user_id UUID,
  ADD COLUMN IF NOT EXISTS executed_by_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS executed_at TIMESTAMPTZ;
