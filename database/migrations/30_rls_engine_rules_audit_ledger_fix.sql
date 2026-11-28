-- =============================================================================
-- FICHIER : database/migrations/30_rls_engine_rules_audit_ledger_fix.sql
-- OBJET   : Correctif RLS Fail-Closed manquant sur engine_rules_audit_ledger
-- =============================================================================

BEGIN;

ALTER TABLE IF EXISTS engine_rules_audit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS engine_rules_audit_ledger FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'engine_rules_audit_ledger') THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE tablename = 'engine_rules_audit_ledger' AND policyname = 'tenant_isolation_engine_rules_audit_ledger'
        ) THEN
            CREATE POLICY tenant_isolation_engine_rules_audit_ledger ON engine_rules_audit_ledger
                USING (
                    current_setting('app.system_context', true) = 'true'
                    OR tenant_id::text = current_setting('app.current_tenant_id', true)
                )
                WITH CHECK (
                    current_setting('app.system_context', true) = 'true'
                    OR tenant_id::text = current_setting('app.current_tenant_id', true)
                );
        END IF;
    END IF;
END $$;

COMMIT;

