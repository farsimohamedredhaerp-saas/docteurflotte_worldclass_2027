-- =============================================================================
-- Migration 37 : Gate 3 — Cross-Signal Correlation Engine
--
-- OBJECTIF : Implémenter une architecture persistante, idempotente et auditable
-- de corrélation inter-signaux conformément au MASTER REMEDIATION PROGRAM Gate 3 :
--   - Matching par actif, composant et fenêtre temporelle
--   - Conditions de corrélation configurables (correlation_policies)
--   - Détection de doublons et traitement idempotent (idempotency_key unique)
--   - Distinction explicite relation potentielle vs causalité vérifiée
--   - Historique immuable (signal_correlation_history) & ré-évaluation justifiée
--   - Isolation stricte anti-fusion de situations indépendantes sur même véhicule
--
-- SÉCURITÉ : FORCE ROW LEVEL SECURITY sur 100% des tables avec df_tenant_role.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. TABLE : correlation_policies
-- Conditions de corrélation configurables (globales si tenant_id IS NULL,
-- ou surchargées par tenant).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS correlation_policies (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                       UUID REFERENCES tenants(id) ON DELETE CASCADE,
    policy_code                     TEXT NOT NULL,
    name_fr                         TEXT NOT NULL,
    component_domain                TEXT NOT NULL CHECK (component_domain IN (
                                        'FUEL_SYSTEM',
                                        'ENGINE_THERMAL',
                                        'IDLE_OPERATIONS',
                                        'SAFETY_DVIR',
                                        'MAINTENANCE_SCHEDULE',
                                        'ODOMETER_INTEGRITY',
                                        'BRAKING',
                                        'FISCAL_COMPLIANCE',
                                        'GENERAL'
                                    )),
    eligible_rule_ids               TEXT[] NOT NULL,
    time_window_minutes             INTEGER NOT NULL CHECK (time_window_minutes > 0) DEFAULT 240,
    duplicate_window_minutes        INTEGER NOT NULL CHECK (duplicate_window_minutes >= 0) DEFAULT 30,
    require_same_asset              BOOLEAN NOT NULL DEFAULT TRUE,
    require_same_component          BOOLEAN NOT NULL DEFAULT TRUE,
    min_signals_for_corroboration   INTEGER NOT NULL CHECK (min_signals_for_corroboration >= 2) DEFAULT 2,
    is_active                       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_correlation_policies_global_code
    ON correlation_policies (policy_code)
    WHERE tenant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_correlation_policies_tenant_code
    ON correlation_policies (tenant_id, policy_code)
    WHERE tenant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_correlation_policies_domain
    ON correlation_policies (component_domain, is_active);

-- ---------------------------------------------------------------------------
-- 2. TABLE : signal_correlations
-- Dossier de corrélation persistant regroupant des signaux liés.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS signal_correlations (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    correlation_code                TEXT NOT NULL UNIQUE,
    tenant_id                       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    policy_id                       UUID REFERENCES correlation_policies(id) ON DELETE SET NULL,
    policy_code                     TEXT NOT NULL,
    asset_id                        UUID REFERENCES assets(id) ON DELETE SET NULL,
    component_domain                TEXT NOT NULL,
    relationship_classification     TEXT NOT NULL DEFAULT 'POTENTIAL_RELATIONSHIP' CHECK (
                                        relationship_classification IN (
                                            'POTENTIAL_RELATIONSHIP',
                                            'CORROBORATED_PATTERN',
                                            'VERIFIED_CAUSALITY'
                                        )
                                    ),
    status                          TEXT NOT NULL DEFAULT 'OPEN' CHECK (
                                        status IN (
                                            'OPEN',
                                            'UNDER_REVIEW',
                                            'CONFIRMED',
                                            'DISMISSED',
                                            'SUPERSEDED'
                                        )
                                    ),
    confidence_score                NUMERIC(5, 4) NOT NULL DEFAULT 0.5000 CHECK (
                                        confidence_score >= 0 AND confidence_score <= 1
                                    ),
    evidence_quality                TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (
                                        evidence_quality IN ('HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')
                                    ),
    signal_count                    INTEGER NOT NULL DEFAULT 1,
    duplicate_count                 INTEGER NOT NULL DEFAULT 0,
    window_start                    TIMESTAMPTZ NOT NULL,
    window_end                      TIMESTAMPTZ NOT NULL,
    reevaluation_count              INTEGER NOT NULL DEFAULT 0,
    last_reevaluated_at             TIMESTAMPTZ,
    verified_by_user_id             UUID,
    verified_by_email               TEXT,
    verified_at                     TIMESTAMPTZ,
    causality_justification         TEXT,
    summary_fr                      TEXT NOT NULL,
    metadata                        JSONB NOT NULL DEFAULT '{}',
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sc_tenant_asset_domain
    ON signal_correlations (tenant_id, asset_id, component_domain, status, window_end DESC);

CREATE INDEX IF NOT EXISTS idx_sc_tenant_status
    ON signal_correlations (tenant_id, status, updated_at DESC);

-- ---------------------------------------------------------------------------
-- 3. TABLE : signal_correlation_members
-- Rattachement idempotent d'exécutions de règles à une corrélation + doublons.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS signal_correlation_members (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    correlation_id                  UUID NOT NULL REFERENCES signal_correlations(id) ON DELETE CASCADE,
    signal_execution_id             UUID REFERENCES signal_rule_executions(id) ON DELETE SET NULL,
    rule_id                         TEXT NOT NULL,
    rule_version                    TEXT NOT NULL DEFAULT '1.0',
    source_event_ref                TEXT,
    asset_id                        UUID REFERENCES assets(id) ON DELETE SET NULL,
    component_domain                TEXT NOT NULL,
    signal_timestamp                TIMESTAMPTZ NOT NULL,
    evidence_refs                   JSONB NOT NULL DEFAULT '[]',
    idempotency_key                 TEXT NOT NULL,
    is_duplicate                    BOOLEAN NOT NULL DEFAULT FALSE,
    duplicate_of_member_id          UUID REFERENCES signal_correlation_members(id) ON DELETE SET NULL,
    match_reasons                   JSONB NOT NULL DEFAULT '[]',
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_scm_tenant_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_scm_correlation
    ON signal_correlation_members (correlation_id, signal_timestamp ASC);

CREATE INDEX IF NOT EXISTS idx_scm_tenant_asset_rule_time
    ON signal_correlation_members (tenant_id, asset_id, rule_id, signal_timestamp DESC);

-- ---------------------------------------------------------------------------
-- 4. TABLE : signal_correlation_history
-- Journal immuable append-only de l'évolution et des ré-évaluations.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS signal_correlation_history (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    correlation_id                  UUID NOT NULL REFERENCES signal_correlations(id) ON DELETE CASCADE,
    action_type                     TEXT NOT NULL CHECK (action_type IN (
                                        'CREATED',
                                        'SIGNAL_ATTACHED',
                                        'DUPLICATE_DETECTED',
                                        'REEVALUATED',
                                        'CAUSALITY_VERIFIED',
                                        'STATUS_CHANGED'
                                    )),
    previous_classification         TEXT,
    new_classification              TEXT,
    previous_confidence             NUMERIC(5, 4),
    new_confidence                  NUMERIC(5, 4),
    actor_user_id                   UUID,
    actor_email                     TEXT,
    reason_fr                       TEXT NOT NULL,
    snapshot                        JSONB NOT NULL DEFAULT '{}',
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sch_correlation_time
    ON signal_correlation_history (correlation_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 5. POLITIQUES PAR DÉFAUT (idempotentes, cloisonnées par composant)
-- Empêche la fusion de situations indépendantes sur le même véhicule.
-- ---------------------------------------------------------------------------
INSERT INTO correlation_policies (
    tenant_id, policy_code, name_fr, component_domain, eligible_rule_ids,
    time_window_minutes, duplicate_window_minutes, require_same_asset,
    require_same_component, min_signals_for_corroboration, is_active
) VALUES
(
    NULL,
    'CORR_FUEL_INTEGRITY',
    'Corrélation Intégrité Carburant (CUSUM + Pleins Fantômes)',
    'FUEL_SYSTEM',
    ARRAY['RULE_T01_CUSUM', 'R6', 'RULE_T02_GHOST_REFUEL', 'R8'],
    360,
    30,
    TRUE,
    TRUE,
    2,
    TRUE
),
(
    NULL,
    'CORR_ENGINE_THERMAL',
    'Corrélation Thermique & Sécurité Moteur (R1 + Dérives Moteur)',
    'ENGINE_THERMAL',
    ARRAY['R1'],
    120,
    15,
    TRUE,
    TRUE,
    2,
    TRUE
),
(
    NULL,
    'CORR_IDLE_OPERATIONS',
    'Corrélation Ralenti Prolongé J1939 (T04 / R17)',
    'IDLE_OPERATIONS',
    ARRAY['RULE_T04_IDLE_WASTE', 'R17'],
    240,
    30,
    TRUE,
    TRUE,
    2,
    TRUE
),
(
    NULL,
    'CORR_SAFETY_DVIR',
    'Corrélation Défauts Critiques DVIR (R16)',
    'SAFETY_DVIR',
    ARRAY['R16'],
    720,
    60,
    TRUE,
    TRUE,
    2,
    TRUE
),
(
    NULL,
    'CORR_MAINTENANCE_COMPLIANCE',
    'Corrélation Échéances Maintenance & Odomètre (DEC-001/002 + R7 + A03)',
    'MAINTENANCE_SCHEDULE',
    ARRAY['RULE-DEC-001', 'RULE-DEC-002', 'R2', 'R7', 'RULE_A03_ODOMETER_CHECK'],
    1440,
    120,
    TRUE,
    TRUE,
    2,
    TRUE
)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 6. RLS : Isolation multi-tenant stricte (FORCE RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE correlation_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE correlation_policies FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cp_tenant_select ON correlation_policies;
CREATE POLICY cp_tenant_select ON correlation_policies
    FOR SELECT
    TO df_tenant_role
    USING (
        tenant_id IS NULL
        OR tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID
    );

DROP POLICY IF EXISTS cp_tenant_write ON correlation_policies;
CREATE POLICY cp_tenant_write ON correlation_policies
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE signal_correlations ENABLE ROW LEVEL SECURITY;
ALTER TABLE signal_correlations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sc_tenant_isolation ON signal_correlations;
CREATE POLICY sc_tenant_isolation ON signal_correlations
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE signal_correlation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE signal_correlation_members FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS scm_tenant_isolation ON signal_correlation_members;
CREATE POLICY scm_tenant_isolation ON signal_correlation_members
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE signal_correlation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE signal_correlation_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sch_tenant_isolation ON signal_correlation_history;
CREATE POLICY sch_tenant_isolation ON signal_correlation_history
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

-- Privilèges applicatifs minimaux (signal_correlation_history est append-only)
GRANT SELECT, INSERT, UPDATE ON correlation_policies TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON signal_correlations TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT ON signal_correlation_members TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT ON signal_correlation_history TO df_tenant_role, df_runtime_app;

COMMENT ON TABLE correlation_policies IS
    'Conditions configurables de corrélation inter-signaux par domaine composant (Gate 3).';
COMMENT ON TABLE signal_correlations IS
    'Corrélations persistantes distinguant POTENTIAL_RELATIONSHIP, CORROBORATED_PATTERN et VERIFIED_CAUSALITY.';
COMMENT ON TABLE signal_correlation_members IS
    'Rattachement idempotent des exécutions de règles aux corrélations avec détection de doublons.';
COMMENT ON TABLE signal_correlation_history IS
    'Historique immuable append-only des créations, rattachements, doublons, ré-évaluations et vérifications de causalité.';

COMMIT;
