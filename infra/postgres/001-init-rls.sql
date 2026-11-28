-- =============================================================================
-- FICHIER : infra/postgres/001-init-rls.sql
-- OBJET   : Initialisation PostgreSQL de production (Extensions & Rôles RLS séparés)
--           Monté dans /docker-entrypoint-initdb.d/001-init-rls.sql par compose.prod.yaml
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'df_tenant_role') THEN
    CREATE ROLE df_tenant_role WITH NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'df_runtime_app') THEN
    CREATE ROLE df_runtime_app WITH LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;

  GRANT df_tenant_role TO df_runtime_app;
  REVOKE CREATE ON SCHEMA public FROM PUBLIC, df_tenant_role, df_runtime_app;
  GRANT USAGE ON SCHEMA public TO df_tenant_role, df_runtime_app;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO df_tenant_role, df_runtime_app;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO df_tenant_role, df_runtime_app;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO df_tenant_role, df_runtime_app;
END $$;
