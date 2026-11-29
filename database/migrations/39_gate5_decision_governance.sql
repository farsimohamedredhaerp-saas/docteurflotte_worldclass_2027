-- =============================================================================
-- Migration 39 : Gate 5 — Decision Governance, Versioning, Approval History &
--                Persistent Dispatch Decisions
--
-- OBJECTIF :
--   1. Rendre toutes les décisions persistantes et reconstructibles :
--      Requester / Approver / Executor, Justification, Evidence, Rule & Policy
--      context, Decision version, Approval history, Decision outcome.
--   2. Persister les évaluations de dispatch (`dispatch_decision_records`) et
--      éliminer les faux identifiants d'OT en mémoire.
--   3. Enforcer FORCE ROW LEVEL SECURITY sur toutes les nouvelles tables.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Enrichissement idempotent de decision_recommendations
-- ---------------------------------------------------------------------------
ALTER TABLE decision_recommendations
    ADD COLUMN IF NOT EXISTS decision_version       INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS justification          TEXT,
    ADD COLUMN IF NOT EXISTS evidence_refs          JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN IF NOT EXISTS policy_context         JSONB NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS decision_outcome       TEXT,
    ADD COLUMN IF NOT EXISTS control_case_id        UUID REFERENCES control_cases(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- 2. TABLE : decision_approval_history (append-only)
-- Historique immuable de chaque demande, approbation, rejet, blocage SoD et exécution.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS decision_approval_history (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    decision_id             UUID NOT NULL REFERENCES decision_recommendations(id) ON DELETE CASCADE,
    decision_version        INTEGER NOT NULL DEFAULT 1,
    action_type             TEXT NOT NULL CHECK (action_type IN (
                                'REQUESTED',
                                'APPROVED',
                                'DISMISSED',
                                'EXECUTED',
                                'SOD_BLOCKED',
                                'EVIDENCE_BLOCKED',
                                'VERSION_UPDATED'
                            )),
    actor_user_id           UUID,
    actor_email             TEXT,
    actor_role              TEXT,
    justification           TEXT,
    evidence_refs           JSONB NOT NULL DEFAULT '[]',
    policy_context          JSONB NOT NULL DEFAULT '{}',
    outcome                 TEXT NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dah_decision_time
    ON decision_approval_history (decision_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_dah_tenant_time
    ON decision_approval_history (tenant_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 3. TABLE : dispatch_decision_records
-- Persistance reconstructible des décisions de dispatch (/decisions/evaluate-dispatch
-- et /api/v1/dispatch/evaluate-with-route).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dispatch_decision_records (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    decision_code               TEXT NOT NULL UNIQUE,
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    mission_id                  TEXT NOT NULL,
    decision_version            INTEGER NOT NULL DEFAULT 1,
    decision_outcome            TEXT NOT NULL,
    requested_by_user_id        UUID,
    requested_by_email          TEXT,
    requested_by_role           TEXT,
    approved_by_user_id         UUID,
    approved_by_email           TEXT,
    approved_at                 TIMESTAMPTZ,
    executed_by_user_id         UUID,
    executed_by_email           TEXT,
    executed_at                 TIMESTAMPTZ,
    assigned_vehicle_id         TEXT,
    assigned_registration_plate TEXT,
    assigned_driver_id          TEXT,
    assigned_driver_name        TEXT,
    justification               TEXT,
    evidence_refs               JSONB NOT NULL DEFAULT '[]',
    policy_context              JSONB NOT NULL DEFAULT '{}',
    violations_detected         JSONB NOT NULL DEFAULT '[]',
    persisted_work_order_ids    JSONB NOT NULL DEFAULT '[]',
    ranked_substitutions        JSONB NOT NULL DEFAULT '[]',
    full_snapshot               JSONB NOT NULL DEFAULT '{}',
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ddr_tenant_time
    ON dispatch_decision_records (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ddr_tenant_mission
    ON dispatch_decision_records (tenant_id, mission_id);

-- ---------------------------------------------------------------------------
-- 4. RLS : Isolation multi-tenant stricte (FORCE RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE decision_approval_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE decision_approval_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dah_tenant_isolation ON decision_approval_history;
CREATE POLICY dah_tenant_isolation ON decision_approval_history
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE dispatch_decision_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_decision_records FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ddr_tenant_isolation ON dispatch_decision_records;
CREATE POLICY ddr_tenant_isolation ON dispatch_decision_records
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

-- Privilèges applicatifs minimaux (decision_approval_history append-only)
GRANT SELECT, INSERT ON decision_approval_history TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON dispatch_decision_records TO df_tenant_role, df_runtime_app;

COMMENT ON TABLE decision_approval_history IS
    'Historique immuable append-only des demandes, approbations, rejets, blocages SoD et exécutions (Gate 5).';
COMMENT ON TABLE dispatch_decision_records IS
    'Décisions de dispatch persistantes et reconstructibles sans faux identifiants d''OT en mémoire (Gate 5).';

COMMIT;
