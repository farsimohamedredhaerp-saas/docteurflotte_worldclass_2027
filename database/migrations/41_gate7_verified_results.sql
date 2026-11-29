-- =============================================================================
-- Migration 41 : Gate 7 — Verified Results, Persistent Outcomes,
--                Outcome-to-Evidence Links & Persistent VHI History
--
-- OBJECTIF :
--   1. Persister les résultats opérationnels en distinguant strictement :
--      EXPECTED (estimé) / REPORTED (déclaré) / MEASURED (mesuré) / VERIFIED (vérifié).
--   2. Relier explicitement chaque résultat à ses preuves (`outcome_evidence_links`).
--   3. Persister le recalcul VHI (`asset_vhi_history`) en état PENDING_VERIFICATION
--      jusqu'à vérification explicite (la clôture d'un OT n'implique jamais une
--      réparation réussie sans preuve de vérification).
--   4. Appliquer FORCE ROW LEVEL SECURITY sur toutes les tables avec df_tenant_role.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. TABLE : operational_outcomes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS operational_outcomes (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    outcome_code                TEXT NOT NULL UNIQUE,
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    outcome_category            TEXT NOT NULL CHECK (outcome_category IN (
                                    'REPAIR_EFFECTIVENESS',
                                    'COST_SAVING',
                                    'DOWNTIME_REDUCTION',
                                    'FUEL_LOSS_RECOVERY',
                                    'SAFETY_COMPLIANCE',
                                    'VHI_RECOVERY'
                                )),
    status                      TEXT NOT NULL DEFAULT 'EXPECTED' CHECK (status IN (
                                    'EXPECTED',
                                    'REPORTED',
                                    'MEASURED',
                                    'VERIFIED',
                                    'REFUTED'
                                )),

    -- Liaisons amont (Chaîne DATA -> ACTION -> RESULT)
    asset_id                    UUID REFERENCES assets(id) ON DELETE SET NULL,
    action_id                   UUID REFERENCES operational_actions(id) ON DELETE SET NULL,
    decision_id                 UUID REFERENCES decision_recommendations(id) ON DELETE SET NULL,
    work_order_id               UUID REFERENCES work_orders(id) ON DELETE SET NULL,
    control_case_id             UUID REFERENCES control_cases(id) ON DELETE SET NULL,

    -- Niveau 1 : Résultat attendu (toujours explicitement étiqueté comme estimation si estimé)
    expected_value              NUMERIC(14, 4),
    expected_unit               TEXT,
    expected_is_estimate        BOOLEAN NOT NULL DEFAULT TRUE,
    expected_assumptions        JSONB NOT NULL DEFAULT '{}',

    -- Niveau 2 : Résultat déclaré (terrain / atelier)
    reported_value              NUMERIC(14, 4),
    reported_by_user_id         UUID,
    reported_by_email           TEXT,
    reported_at                 TIMESTAMPTZ,
    reported_notes              TEXT,

    -- Niveau 3 : Résultat mesuré (télémétrie / factures / compteurs)
    measured_value              NUMERIC(14, 4),
    measured_source             TEXT,
    measured_at                 TIMESTAMPTZ,
    measured_metrics            JSONB NOT NULL DEFAULT '{}',

    -- Niveau 4 : Résultat vérifié (exige preuve(s) dans outcome_evidence_links)
    verified_value              NUMERIC(14, 4),
    verified_by_user_id         UUID,
    verified_by_email           TEXT,
    verified_at                 TIMESTAMPTZ,
    verification_notes          TEXT,
    repair_verified_successful  BOOLEAN,
    variance_vs_expected        NUMERIC(14, 4),

    summary_fr                  TEXT NOT NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_oo_tenant_status
    ON operational_outcomes (tenant_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_oo_work_order
    ON operational_outcomes (work_order_id)
    WHERE work_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_oo_action
    ON operational_outcomes (action_id)
    WHERE action_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. TABLE : outcome_evidence_links
-- Relations explicites résultat <-> preuve par étape (EXPECTED/REPORTED/MEASURED/VERIFIED).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS outcome_evidence_links (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    outcome_id                  UUID NOT NULL REFERENCES operational_outcomes(id) ON DELETE CASCADE,
    evidence_id                 TEXT NOT NULL,
    evidence_type               TEXT NOT NULL,
    evidence_level              TEXT,
    stage                       TEXT NOT NULL CHECK (stage IN (
                                    'EXPECTED',
                                    'REPORTED',
                                    'MEASURED',
                                    'VERIFIED'
                                )),
    notes                       TEXT,
    linked_by_user_id           UUID,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_oel_outcome
    ON outcome_evidence_links (outcome_id, stage);

-- ---------------------------------------------------------------------------
-- 3. TABLE : asset_vhi_history
-- Persistance du recalcul VHI (remplace le calcul éphémère en mémoire).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS asset_vhi_history (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    asset_id                    UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    work_order_id               UUID REFERENCES work_orders(id) ON DELETE SET NULL,
    outcome_id                  UUID REFERENCES operational_outcomes(id) ON DELETE SET NULL,
    previous_vhi                NUMERIC(5, 2),
    recalculated_vhi            NUMERIC(5, 2) NOT NULL CHECK (recalculated_vhi >= 0 AND recalculated_vhi <= 100),
    verification_status         TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK (
                                    verification_status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED')
                                ),
    is_estimate                 BOOLEAN NOT NULL DEFAULT TRUE,
    calculation_basis           JSONB NOT NULL DEFAULT '{}',
    verified_by_user_id         UUID,
    verified_at                 TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_avh_tenant_asset_time
    ON asset_vhi_history (tenant_id, asset_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 4. RLS : Isolation multi-tenant stricte (FORCE RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE operational_outcomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_outcomes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oo_tenant_isolation ON operational_outcomes;
CREATE POLICY oo_tenant_isolation ON operational_outcomes
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE outcome_evidence_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE outcome_evidence_links FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oel_tenant_isolation ON outcome_evidence_links;
CREATE POLICY oel_tenant_isolation ON outcome_evidence_links
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE asset_vhi_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_vhi_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS avh_tenant_isolation ON asset_vhi_history;
CREATE POLICY avh_tenant_isolation ON asset_vhi_history
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

-- Privilèges applicatifs minimaux
GRANT SELECT, INSERT, UPDATE ON operational_outcomes TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT ON outcome_evidence_links TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON asset_vhi_history TO df_tenant_role, df_runtime_app;

COMMENT ON TABLE operational_outcomes IS
    'Résultats opérationnels persistants distinguant EXPECTED, REPORTED, MEASURED et VERIFIED (Gate 7).';
COMMENT ON TABLE outcome_evidence_links IS
    'Relations explicites résultat-preuve par étape de vérification (Gate 7).';
COMMENT ON TABLE asset_vhi_history IS
    'Historique persistant des recalculs VHI avec statut PENDING_VERIFICATION jusqu à preuve (Gate 7).';

COMMIT;
