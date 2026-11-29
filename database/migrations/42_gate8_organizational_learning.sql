-- =============================================================================
-- Migration 42 : Gate 8 — Organizational Learning & Governed Rule Evolution
--
-- OBJECTIF :
--   1. Capitaliser l'apprentissage organisationnel exclusivement à partir de
--      résultats vérifiés (Gate 7) : analyse causes racines, leçons apprises,
--      identification de pannes récurrentes, revue post-intervention, propositions
--      d'amélioration.
--   2. Encadrer toute demande de changement de règle (`learning_rule_change_requests`)
--      avec approbations versionnées (`learning_rule_change_approvals`) et verrou
--      strict empêchant toute modification automatique des règles de production.
--   3. Enforcer FORCE ROW LEVEL SECURITY sur toutes les tables avec df_tenant_role.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. TABLE : learning_post_intervention_reviews
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS learning_post_intervention_reviews (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_code                 TEXT NOT NULL UNIQUE,
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    outcome_id                  UUID NOT NULL REFERENCES operational_outcomes(id) ON DELETE RESTRICT,
    asset_id                    UUID REFERENCES assets(id) ON DELETE SET NULL,
    control_case_id             UUID REFERENCES control_cases(id) ON DELETE SET NULL,
    work_order_id               UUID REFERENCES work_orders(id) ON DELETE SET NULL,
    decision_id                 UUID REFERENCES decision_recommendations(id) ON DELETE SET NULL,

    component_domain            TEXT NOT NULL,
    root_cause_category         TEXT NOT NULL,
    root_cause_analysis_fr      TEXT NOT NULL,
    lessons_learned_fr          TEXT NOT NULL,
    improvement_proposals       JSONB NOT NULL DEFAULT '[]',

    is_recurring_failure        BOOLEAN NOT NULL DEFAULT FALSE,
    recurrence_count            INTEGER NOT NULL DEFAULT 1 CHECK (recurrence_count >= 1),

    status                      TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
                                    'DRAFT',
                                    'VALIDATED',
                                    'ARCHIVED'
                                )),
    reviewer_user_id            UUID,
    reviewer_email              TEXT,
    validated_by_user_id        UUID,
    validated_by_email          TEXT,
    validated_at                TIMESTAMPTZ,

    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lpir_tenant_domain_cause
    ON learning_post_intervention_reviews (tenant_id, component_domain, root_cause_category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lpir_outcome
    ON learning_post_intervention_reviews (outcome_id);

-- ---------------------------------------------------------------------------
-- 2. TABLE : learning_rule_change_requests
-- Demandes versionnées de changement de règle (jamais auto-appliquées).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS learning_rule_change_requests (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_code                TEXT NOT NULL UNIQUE,
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    review_id                   UUID REFERENCES learning_post_intervention_reviews(id) ON DELETE SET NULL,
    outcome_id                  UUID NOT NULL REFERENCES operational_outcomes(id) ON DELETE RESTRICT,

    rule_id                     TEXT NOT NULL,
    current_rule_version        TEXT NOT NULL,
    proposed_rule_version       TEXT NOT NULL,
    proposed_changes            JSONB NOT NULL DEFAULT '{}',
    justification_fr            TEXT NOT NULL,

    origin_source               TEXT NOT NULL DEFAULT 'HUMAN_REVIEW' CHECK (origin_source IN (
                                    'HUMAN_REVIEW',
                                    'AI_ASSISTED_HUMAN_REVIEW'
                                )),
    -- Verrou structurel : aucune modification automatique de règle de production autorisée
    auto_apply_forbidden        BOOLEAN NOT NULL DEFAULT TRUE CHECK (auto_apply_forbidden = TRUE),

    status                      TEXT NOT NULL DEFAULT 'PROPOSED' CHECK (status IN (
                                    'PROPOSED',
                                    'UNDER_REVIEW',
                                    'APPROVED',
                                    'REJECTED',
                                    'APPLIED_MANUALLY'
                                )),
    approval_version            INTEGER NOT NULL DEFAULT 1 CHECK (approval_version >= 1),

    requested_by_user_id        UUID,
    requested_by_email          TEXT,
    approved_by_user_id         UUID,
    approved_by_email           TEXT,
    approved_at                 TIMESTAMPTZ,
    approval_notes              TEXT,

    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lrcr_tenant_rule
    ON learning_rule_change_requests (tenant_id, rule_id, status, created_at DESC);

-- ---------------------------------------------------------------------------
-- 3. TABLE : learning_rule_change_approvals (append-only)
-- Historique versionné des approbations et rejets humains.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS learning_rule_change_approvals (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    change_request_id           UUID NOT NULL REFERENCES learning_rule_change_requests(id) ON DELETE CASCADE,
    approval_version            INTEGER NOT NULL,
    decision                    TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
    actor_user_id               UUID NOT NULL,
    actor_email                 TEXT,
    notes_fr                    TEXT NOT NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lrca_request_time
    ON learning_rule_change_approvals (change_request_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 4. RLS : Isolation multi-tenant stricte (FORCE RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE learning_post_intervention_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_post_intervention_reviews FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lpir_tenant_isolation ON learning_post_intervention_reviews;
CREATE POLICY lpir_tenant_isolation ON learning_post_intervention_reviews
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE learning_rule_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_rule_change_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lrcr_tenant_isolation ON learning_rule_change_requests;
CREATE POLICY lrcr_tenant_isolation ON learning_rule_change_requests
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE learning_rule_change_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_rule_change_approvals FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lrca_tenant_isolation ON learning_rule_change_approvals;
CREATE POLICY lrca_tenant_isolation ON learning_rule_change_approvals
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

-- Privilèges applicatifs minimaux
GRANT SELECT, INSERT, UPDATE ON learning_post_intervention_reviews TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON learning_rule_change_requests TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT ON learning_rule_change_approvals TO df_tenant_role, df_runtime_app;

COMMENT ON TABLE learning_post_intervention_reviews IS
    'Revues post-intervention, causes racines, leçons apprises et détection de pannes récurrentes (Gate 8).';
COMMENT ON TABLE learning_rule_change_requests IS
    'Demandes versionnées de changement de règle soumises à validation humaine (auto_apply_forbidden = TRUE, Gate 8).';
COMMENT ON TABLE learning_rule_change_approvals IS
    'Historique immuable append-only des approbations/rejets de changements de règles (Gate 8).';

COMMIT;
