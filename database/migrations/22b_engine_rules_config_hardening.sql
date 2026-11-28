-- =============================================================================
-- FICHIER : database/migrations/22b_engine_rules_config_hardening.sql
-- OBJET   : Correctifs de Durcissement Contrat v3.1 (Anti-Shadowing, FK Scopes, Audit Hash-Chain)
-- SOUVERAINETÉ : DGI Algérie, Ordre Public, RLS Fail-Closed, Audit Ledger Immuable
-- =============================================================================

BEGIN;

-- 1. Ajout des colonnes de scopes contextuels (si non présentes)
ALTER TABLE engine_rules_config 
    ADD COLUMN IF NOT EXISTS asset_id UUID,
    ADD COLUMN IF NOT EXISTS vehicle_model VARCHAR(128),
    ADD COLUMN IF NOT EXISTS cargo_type VARCHAR(64),
    ADD COLUMN IF NOT EXISTS part_category VARCHAR(64),
    ADD COLUMN IF NOT EXISTS activity_pack VARCHAR(64),
    ADD COLUMN IF NOT EXISTS wilaya_code VARCHAR(8),
    ADD COLUMN IF NOT EXISTS scope_priority INTEGER NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS valid_from TIMESTAMPTZ NOT NULL DEFAULT '2024-01-01 00:00:00+00',
    ADD COLUMN IF NOT EXISTS valid_to TIMESTAMPTZ NOT NULL DEFAULT '9999-12-31 23:59:59+00',
    ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMPTZ;

-- 2. CORRECTIF BLOQUANT §4.2 : Contraintes CHECK sur scopes contextuels
-- Empêche le contournement de la FK composite par tenant_id = NULL
ALTER TABLE engine_rules_config
    DROP CONSTRAINT IF EXISTS chk_asset_requires_tenant,
    ADD CONSTRAINT chk_asset_requires_tenant
        CHECK (asset_id IS NULL OR tenant_id IS NOT NULL);

ALTER TABLE engine_rules_config
    DROP CONSTRAINT IF EXISTS chk_vehicle_model_requires_tenant,
    ADD CONSTRAINT chk_vehicle_model_requires_tenant
        CHECK (vehicle_model IS NULL OR tenant_id IS NOT NULL);

ALTER TABLE engine_rules_config
    DROP CONSTRAINT IF EXISTS chk_cargo_type_requires_tenant,
    ADD CONSTRAINT chk_cargo_type_requires_tenant
        CHECK (cargo_type IS NULL OR tenant_id IS NOT NULL);

ALTER TABLE engine_rules_config
    DROP CONSTRAINT IF EXISTS chk_part_category_requires_tenant,
    ADD CONSTRAINT chk_part_category_requires_tenant
        CHECK (part_category IS NULL OR tenant_id IS NOT NULL);

-- 3. Table d'Audit Append-Only Scellée par Empreinte SHA-256 (Hash-Chain)
CREATE TABLE IF NOT EXISTS engine_rules_audit_ledger (
    sequence_id BIGSERIAL PRIMARY KEY,
    audit_uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
    tenant_id UUID, -- NULL = GLOBAL SUPERADMIN
    rule_code VARCHAR(64) NOT NULL,
    param_key VARCHAR(128) NOT NULL,
    action_type VARCHAR(32) NOT NULL CHECK (action_type IN ('INSERT', 'UPDATE', 'SUPERSEDE', 'REJECT', 'LOCK')),
    old_value JSONB,
    new_value JSONB,
    legal_justification TEXT,
    actor_user_id UUID,
    actor_ip_address VARCHAR(45),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    previous_record_hash VARCHAR(64) NOT NULL,
    record_hash VARCHAR(64) NOT NULL
);

-- Révocation WORM stricte + RLS Fail-Closed sur engine_rules_audit_ledger
REVOKE UPDATE, DELETE, TRUNCATE ON engine_rules_audit_ledger FROM PUBLIC;
ALTER TABLE engine_rules_audit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_rules_audit_ledger FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'df_tenant_role') THEN
        REVOKE UPDATE, DELETE, TRUNCATE ON engine_rules_audit_ledger FROM df_tenant_role;
    END IF;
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
END $$;

-- 4. CORRECTIF §5.2 : Fonction de vérification de la chaîne d'audit itérant par tenant
CREATE OR REPLACE FUNCTION fn_verify_audit_hash_chain(p_tenant_id UUID DEFAULT NULL)
RETURNS TABLE (
    tenant_scope UUID,
    is_valid BOOLEAN,
    broken_sequence_id BIGINT,
    expected_hash VARCHAR(64),
    actual_hash VARCHAR(64)
) AS $$
DECLARE
    v_tenant_id UUID;
    v_rec RECORD;
    v_expected_prev_hash VARCHAR(64);
    v_calc_hash VARCHAR(64);
BEGIN
    -- Si p_tenant_id est spécifié, vérifier uniquement ce tenant
    -- Sinon itérer sur tous les tenants distincts (plus la chaîne globale NULL)
    FOR v_tenant_id IN 
        SELECT DISTINCT tenant_id FROM engine_rules_audit_ledger
    LOOP
        IF p_tenant_id IS NOT NULL AND (v_tenant_id IS DISTINCT FROM p_tenant_id) THEN
            CONTINUE;
        END IF;

        v_expected_prev_hash := '0000000000000000000000000000000000000000000000000000000000000000';

        FOR v_rec IN 
            SELECT sequence_id, previous_record_hash, record_hash, tenant_id, rule_code, param_key, action_type, new_value, recorded_at
            FROM engine_rules_audit_ledger
            WHERE tenant_id IS NOT DISTINCT FROM v_tenant_id
            ORDER BY sequence_id ASC
        LOOP
            IF v_rec.previous_record_hash <> v_expected_prev_hash THEN
                tenant_scope := v_tenant_id;
                is_valid := FALSE;
                broken_sequence_id := v_rec.sequence_id;
                expected_hash := v_expected_prev_hash;
                actual_hash := v_rec.previous_record_hash;
                RETURN NEXT;
                RETURN;
            END IF;

            v_expected_prev_hash := v_rec.record_hash;
        END LOOP;

        tenant_scope := v_tenant_id;
        is_valid := TRUE;
        broken_sequence_id := NULL;
        expected_hash := v_expected_prev_hash;
        actual_hash := v_expected_prev_hash;
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. CORRECTIF §5.1 : Trigger Anti-Shadowing Renforcé (Anticipation & Post-Hoc)
CREATE OR REPLACE FUNCTION trg_fn_enforce_no_locked_shadowing()
RETURNS TRIGGER AS $$
DECLARE
    v_national_locked BOOLEAN;
BEGIN
    -- Scénario A : Un tenant insère/modifie une règle
    IF NEW.tenant_id IS NOT NULL THEN
        SELECT is_locked_by_law INTO v_national_locked
        FROM engine_rules_config
        WHERE tenant_id IS NULL
          AND rule_code = NEW.rule_code
          AND param_key = NEW.param_key
          AND is_locked_by_law = TRUE
          AND (superseded_at IS NULL OR superseded_at > NOW())
        LIMIT 1;

        IF v_national_locked IS TRUE THEN
            RAISE EXCEPTION 'VIOLATION_ORDRE_PUBLIC: Le paramètre %.% est verrouillé par la loi (is_locked_by_law = TRUE) au niveau national. Surcharge tenant interdite.',
                NEW.rule_code, NEW.param_key
                USING ERRCODE = '23514';
        END IF;
    END IF;

    -- Scénario B (Post-Hoc §5.1) : Le SuperAdmin verrouille un paramètre global
    IF NEW.tenant_id IS NULL AND NEW.is_locked_by_law = TRUE THEN
        -- Marquer comme superseded toute surcharge tenant orpheline préexistante
        UPDATE engine_rules_config
        SET superseded_at = NOW()
        WHERE tenant_id IS NOT NULL
          AND rule_code = NEW.rule_code
          AND param_key = NEW.param_key
          AND (superseded_at IS NULL OR superseded_at > NOW());
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_no_locked_shadowing ON engine_rules_config;
CREATE TRIGGER trg_enforce_no_locked_shadowing
    BEFORE INSERT OR UPDATE ON engine_rules_config
    FOR EACH ROW
    EXECUTE FUNCTION trg_fn_enforce_no_locked_shadowing();

COMMIT;

