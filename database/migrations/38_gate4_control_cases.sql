-- =============================================================================
-- Migration 38 : Gate 4 — Control Case Management
--
-- OBJECTIF : Implémenter un domaine générique et réutilisable de Control Cases,
-- strictement distinct des alertes, recommandations et ordres de travail :
--   - Politiques de qualification configurables (ne crée pas un cas pour chaque événement)
--   - Cycle de vie complet avec transitions d'état imposées côté backend
--   - Propriétaire, assignation, timeline, suivi SLA et escalade
--   - Preuves de clôture obligatoires, réouverture tracée et historique d'audit append-only
--   - Liens d'intégration optionnels vers work_orders, claims et decision_recommendations
--
-- SÉCURITÉ : FORCE ROW LEVEL SECURITY sur 100% des tables avec df_tenant_role.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. TABLE : control_case_qualification_policies
-- Détermine quand une corrélation ou un signal justifie la création d'un cas.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS control_case_qualification_policies (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                       UUID REFERENCES tenants(id) ON DELETE CASCADE,
    policy_code                     TEXT NOT NULL,
    name_fr                         TEXT NOT NULL,
    case_type                       TEXT NOT NULL CHECK (case_type IN (
                                        'FUEL_INTEGRITY',
                                        'SAFETY_CRITICAL',
                                        'MAINTENANCE_COMPLIANCE',
                                        'CLAIMS_DISPUTE',
                                        'OPERATIONAL_CONTROL',
                                        'REGULATORY_COMPLIANCE'
                                    )),
    component_domain                TEXT NOT NULL,
    min_correlation_classification  TEXT NOT NULL DEFAULT 'CORROBORATED_PATTERN' CHECK (
                                        min_correlation_classification IN (
                                            'POTENTIAL_RELATIONSHIP',
                                            'CORROBORATED_PATTERN',
                                            'VERIFIED_CAUSALITY'
                                        )
                                    ),
    min_signal_count                INTEGER NOT NULL CHECK (min_signal_count >= 1) DEFAULT 2,
    min_confidence_score            NUMERIC(5, 4) NOT NULL CHECK (min_confidence_score >= 0 AND min_confidence_score <= 1) DEFAULT 0.6500,
    default_priority                TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (
                                        default_priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
                                    ),
    sla_acknowledge_minutes         INTEGER NOT NULL CHECK (sla_acknowledge_minutes > 0) DEFAULT 120,
    sla_resolve_minutes             INTEGER NOT NULL CHECK (sla_resolve_minutes > 0) DEFAULT 1440,
    escalation_after_minutes        INTEGER NOT NULL CHECK (escalation_after_minutes > 0) DEFAULT 720,
    require_closure_evidence        BOOLEAN NOT NULL DEFAULT TRUE,
    is_active                       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ccqp_global_code
    ON control_case_qualification_policies (policy_code)
    WHERE tenant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ccqp_tenant_code
    ON control_case_qualification_policies (tenant_id, policy_code)
    WHERE tenant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ccqp_domain_active
    ON control_case_qualification_policies (component_domain, is_active);

-- ---------------------------------------------------------------------------
-- 2. TABLE : control_cases
-- Dossier de contrôle opérationnel générique (distinct d'une alerte / OT / décision).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS control_cases (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_code                       TEXT NOT NULL UNIQUE,
    tenant_id                       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    case_type                       TEXT NOT NULL CHECK (case_type IN (
                                        'FUEL_INTEGRITY',
                                        'SAFETY_CRITICAL',
                                        'MAINTENANCE_COMPLIANCE',
                                        'CLAIMS_DISPUTE',
                                        'OPERATIONAL_CONTROL',
                                        'REGULATORY_COMPLIANCE'
                                    )),
    qualification_policy_code       TEXT,
    asset_id                        UUID REFERENCES assets(id) ON DELETE SET NULL,

    -- Références amont (Signaux Gate 2, Preuves Gate 1, Corrélations Gate 3)
    source_signal_ids               JSONB NOT NULL DEFAULT '[]',
    evidence_refs                   JSONB NOT NULL DEFAULT '[]',
    correlation_ids                 JSONB NOT NULL DEFAULT '[]',

    -- Qualification & Cycle de vie
    title_fr                        TEXT NOT NULL,
    description_fr                  TEXT NOT NULL,
    priority                        TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (
                                        priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
                                    ),
    status                          TEXT NOT NULL DEFAULT 'OPEN' CHECK (
                                        status IN (
                                            'OPEN',
                                            'TRIAGED',
                                            'IN_INVESTIGATION',
                                            'ACTION_PENDING',
                                            'RESOLVED',
                                            'CLOSED',
                                            'REOPENED',
                                            'CANCELLED'
                                        )
                                    ),

    -- Propriété & Assignation
    owner_user_id                   UUID,
    owner_email                     TEXT,
    assigned_to_user_id             UUID,
    assigned_to_email               TEXT,
    assigned_at                     TIMESTAMPTZ,

    -- SLA & Escalade
    sla_acknowledge_due_at          TIMESTAMPTZ NOT NULL,
    sla_resolve_due_at              TIMESTAMPTZ NOT NULL,
    acknowledged_at                 TIMESTAMPTZ,
    sla_breached                    BOOLEAN NOT NULL DEFAULT FALSE,
    escalation_level                INTEGER NOT NULL DEFAULT 0 CHECK (escalation_level >= 0),
    escalated_at                    TIMESTAMPTZ,
    escalated_to_email              TEXT,

    -- Résolution, Clôture avec preuves & Réouverture
    require_closure_evidence        BOOLEAN NOT NULL DEFAULT TRUE,
    resolution_code                 TEXT,
    resolution_summary              TEXT,
    resolved_at                     TIMESTAMPTZ,
    resolved_by_user_id             UUID,
    resolved_by_email               TEXT,
    closure_evidence_refs           JSONB NOT NULL DEFAULT '[]',
    closed_at                       TIMESTAMPTZ,
    closed_by_user_id               UUID,
    closed_by_email                 TEXT,
    reopen_count                    INTEGER NOT NULL DEFAULT 0 CHECK (reopen_count >= 0),
    last_reopened_at                TIMESTAMPTZ,
    last_reopen_reason              TEXT,

    -- Intégration explicite aux workflows existants (sans fusion d'entités)
    linked_work_order_id            UUID REFERENCES work_orders(id) ON DELETE SET NULL,
    linked_decision_id              UUID REFERENCES decision_recommendations(id) ON DELETE SET NULL,
    linked_claim_id                 UUID,

    metadata                        JSONB NOT NULL DEFAULT '{}',
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cc_tenant_status_priority
    ON control_cases (tenant_id, status, priority, sla_resolve_due_at ASC);

CREATE INDEX IF NOT EXISTS idx_cc_tenant_asset
    ON control_cases (tenant_id, asset_id, created_at DESC)
    WHERE asset_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cc_correlation_ids
    ON control_cases USING GIN (correlation_ids);

-- ---------------------------------------------------------------------------
-- 3. TABLE : control_case_audit_history
-- Timeline & journal d'audit immuable append-only.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS control_case_audit_history (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    case_id                         UUID NOT NULL REFERENCES control_cases(id) ON DELETE CASCADE,
    event_type                      TEXT NOT NULL CHECK (event_type IN (
                                        'CREATED',
                                        'QUALIFIED_FROM_CORRELATION',
                                        'ASSIGNED',
                                        'OWNER_CHANGED',
                                        'STATUS_TRANSITION',
                                        'ESCALATED',
                                        'SLA_BREACHED',
                                        'EVIDENCE_LINKED',
                                        'WORKFLOW_LINKED',
                                        'RESOLVED',
                                        'CLOSED',
                                        'REOPENED'
                                    )),
    previous_status                 TEXT,
    new_status                      TEXT,
    actor_user_id                   UUID,
    actor_email                     TEXT,
    note_fr                         TEXT NOT NULL,
    payload                         JSONB NOT NULL DEFAULT '{}',
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ccah_case_time
    ON control_case_audit_history (case_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 4. POLITIQUES DE QUALIFICATION PAR DÉFAUT (idempotentes)
-- ---------------------------------------------------------------------------
INSERT INTO control_case_qualification_policies (
    tenant_id, policy_code, name_fr, case_type, component_domain,
    min_correlation_classification, min_signal_count, min_confidence_score,
    default_priority, sla_acknowledge_minutes, sla_resolve_minutes,
    escalation_after_minutes, require_closure_evidence, is_active
) VALUES
(
    NULL,
    'QUAL_FUEL_INTEGRITY',
    'Qualification Dossier Intégrité Carburant (>= 2 signaux corroborés)',
    'FUEL_INTEGRITY',
    'FUEL_SYSTEM',
    'CORROBORATED_PATTERN',
    2,
    0.6500,
    'HIGH',
    120,
    1440,
    480,
    TRUE,
    TRUE
),
(
    NULL,
    'QUAL_SAFETY_DVIR_CRITICAL',
    'Qualification Immédiate Défaut Critique Sécurité DVIR',
    'SAFETY_CRITICAL',
    'SAFETY_DVIR',
    'POTENTIAL_RELATIONSHIP',
    1,
    0.5000,
    'CRITICAL',
    30,
    240,
    120,
    TRUE,
    TRUE
),
(
    NULL,
    'QUAL_ENGINE_THERMAL_CRITICAL',
    'Qualification Critique Surchauffe / Sécurité Moteur',
    'SAFETY_CRITICAL',
    'ENGINE_THERMAL',
    'CORROBORATED_PATTERN',
    2,
    0.6000,
    'CRITICAL',
    30,
    360,
    180,
    TRUE,
    TRUE
),
(
    NULL,
    'QUAL_MAINTENANCE_COMPLIANCE',
    'Qualification Dossier Conformité Maintenance (>= 2 signaux corroborés)',
    'MAINTENANCE_COMPLIANCE',
    'MAINTENANCE_SCHEDULE',
    'CORROBORATED_PATTERN',
    2,
    0.6000,
    'MEDIUM',
    240,
    2880,
    1440,
    TRUE,
    TRUE
)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. RLS : Isolation multi-tenant stricte (FORCE RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE control_case_qualification_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE control_case_qualification_policies FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ccqp_tenant_select ON control_case_qualification_policies;
CREATE POLICY ccqp_tenant_select ON control_case_qualification_policies
    FOR SELECT
    TO df_tenant_role
    USING (
        tenant_id IS NULL
        OR tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID
    );

DROP POLICY IF EXISTS ccqp_tenant_write ON control_case_qualification_policies;
CREATE POLICY ccqp_tenant_write ON control_case_qualification_policies
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE control_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE control_cases FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cc_tenant_isolation ON control_cases;
CREATE POLICY cc_tenant_isolation ON control_cases
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE control_case_audit_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE control_case_audit_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ccah_tenant_isolation ON control_case_audit_history;
CREATE POLICY ccah_tenant_isolation ON control_case_audit_history
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

-- Privilèges applicatifs minimaux (control_case_audit_history append-only)
GRANT SELECT, INSERT, UPDATE ON control_case_qualification_policies TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON control_cases TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT ON control_case_audit_history TO df_tenant_role, df_runtime_app;

COMMENT ON TABLE control_case_qualification_policies IS
    'Politiques configurables déterminant quand une corrélation justifie la création d''un Control Case (Gate 4).';
COMMENT ON TABLE control_cases IS
    'Dossiers de contrôle opérationnel persistants, distincts des alertes, recommandations et ordres de travail (Gate 4).';
COMMENT ON TABLE control_case_audit_history IS
    'Timeline et journal d''audit append-only de chaque action sur un Control Case (Gate 4).';

COMMIT;
