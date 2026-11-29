-- =============================================================================
-- Migration 36 : Gate 2 — Persistance de l'Historique des Évaluations de Règles
--
-- OBJECTIF : Implémenter la table signal_rule_executions conformément à
-- AGENTS.md §8.1 et au MASTER REMEDIATION PROGRAM Gate 2.
--
-- Chaque évaluation du Decision Engine DOIT persister :
--   - L'événement source déclenchant
--   - Les références de preuve utilisées
--   - L'ID de règle exécutée et sa version
--   - L'horodatage d'évaluation
--   - Le résultat et l'explication
--   - Le contexte de configuration
--
-- SÉCURITÉ : RLS FORCE avec df_tenant_role (tenant-scoped).
-- Exception : tenant_id nullable pour les évaluations système (R1 global safety).
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- TABLE : signal_rule_executions
-- Historique immuable (append-only) de chaque évaluation de règle métier.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS signal_rule_executions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID REFERENCES tenants(id) ON DELETE CASCADE,

    -- Identité de la règle exécutée (conforme Rule Manifest)
    rule_id                 TEXT NOT NULL,          -- ex: 'RULE-DEC-001', 'R1', 'RULE_T04_IDLE_WASTE'
    rule_version            TEXT NOT NULL DEFAULT '1.0',
    rule_family             TEXT NOT NULL,          -- ex: 'OPERATIONAL', 'PILIER_1_FISCAL'

    -- Contexte d'évaluation
    asset_id                UUID REFERENCES assets(id) ON DELETE SET NULL,
    evaluation_timestamp    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Entrée : événements et preuves sources
    source_event_ref        TEXT,                   -- ex: 'EVT-TELEM-{uuid}', 'DVIR-{id}', 'CUSUM-{id}'
    evidence_refs           JSONB NOT NULL DEFAULT '[]',  -- Array de {evidenceId, evidenceType, level}
    input_metrics           JSONB NOT NULL DEFAULT '{}',  -- Métriques brutes en entrée

    -- Résultat de l'évaluation
    evaluation_result       TEXT NOT NULL CHECK (evaluation_result IN (
                                'SIGNAL_EMITTED',       -- Règle déclenchée, signal créé
                                'NO_SIGNAL',            -- Règle évaluée, seuil non atteint
                                'COERCIVE_BLOCKED',     -- Action coercitive bloquée (R12)
                                'RULE_ERROR',           -- Erreur d'évaluation (données manquantes, exception)
                                'COOLDOWN_SUPPRESSED',  -- Signal supprimé par cooldown R15
                                'QUARANTINED'           -- Données insuffisantes pour évaluation fiable
                            )),
    signal_id               UUID,                   -- FK vers decision_recommendations.id si SIGNAL_EMITTED
    explanation_fr          TEXT,                   -- Explication en français pour l'audit

    -- Traçabilité de la configuration utilisée
    config_snapshot         JSONB NOT NULL DEFAULT '{}',  -- Snapshot des paramètres engine_rules_config utilisés
    content_hash            TEXT,

    -- Métadonnées d'audit
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION compute_sre_content_hash()
RETURNS TRIGGER AS $func$
BEGIN
    NEW.content_hash := encode(sha256((
        NEW.rule_id || '|' ||
        NEW.rule_version || '|' ||
        to_char(NEW.evaluation_timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' ||
        NEW.evaluation_result || '|' ||
        COALESCE(NEW.asset_id::text, 'null') || '|' ||
        COALESCE(NEW.tenant_id::text, 'null')
    )::bytea), 'hex');
    RETURN NEW;
END;
$func$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sre_content_hash ON signal_rule_executions;
CREATE TRIGGER trg_sre_content_hash
    BEFORE INSERT ON signal_rule_executions
    FOR EACH ROW EXECUTE FUNCTION compute_sre_content_hash();

-- Index de performance pour les requêtes d'audit fréquentes
CREATE INDEX IF NOT EXISTS idx_sre_tenant_rule
    ON signal_rule_executions (tenant_id, rule_id, evaluation_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_sre_asset_time
    ON signal_rule_executions (asset_id, evaluation_timestamp DESC)
    WHERE asset_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sre_result
    ON signal_rule_executions (evaluation_result, evaluation_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_sre_signal_id
    ON signal_rule_executions (signal_id)
    WHERE signal_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- TABLE : operational_fault_ledger
-- Registre des fautes opérationnelles (pour le calcul TDOE).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS operational_fault_ledger (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,

    fault_type              TEXT NOT NULL CHECK (fault_type IN (
                                'FALSE_CRITICAL_IMMOBILIZATION',
                                'UNJUSTIFIED_FINANCIAL_RETENTION',
                                'UNFOUNDED_FRAUD_ACCUSATION',
                                'PREVENTABLE_BREAKDOWN_MISSED'
                            )),
    related_decision_id     UUID REFERENCES decision_recommendations(id) ON DELETE SET NULL,
    related_work_order_id   UUID REFERENCES work_orders(id) ON DELETE SET NULL,
    asset_id                UUID REFERENCES assets(id) ON DELETE SET NULL,

    description_fr          TEXT NOT NULL,
    reported_by_user_id     UUID,
    reported_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at             TIMESTAMPTZ,
    is_contested            BOOLEAN NOT NULL DEFAULT FALSE,

    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ofl_tenant_time
    ON operational_fault_ledger (tenant_id, reported_at DESC);

-- ---------------------------------------------------------------------------
-- RLS : Isolation multi-tenant stricte sur les deux tables
-- ---------------------------------------------------------------------------
ALTER TABLE signal_rule_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE signal_rule_executions FORCE ROW LEVEL SECURITY;

-- Lecture : un tenant ne voit que ses propres évaluations
-- Les évaluations avec tenant_id IS NULL sont des évaluations système globales
-- accessibles uniquement par le rôle superadmin
DROP POLICY IF EXISTS sre_tenant_isolation ON signal_rule_executions;
CREATE POLICY sre_tenant_isolation ON signal_rule_executions
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE operational_fault_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_fault_ledger FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ofl_tenant_isolation ON operational_fault_ledger;
CREATE POLICY ofl_tenant_isolation ON operational_fault_ledger
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

-- Privilèges minimaux pour les rôles applicatifs runtime (append-only sur signal_rule_executions)
GRANT SELECT, INSERT ON signal_rule_executions TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON operational_fault_ledger TO df_tenant_role, df_runtime_app;

-- ---------------------------------------------------------------------------
-- Vue TDOE par tenant (lecture seule, calculée à la demande)
-- Conforme à la formule TDOE de AGENTS.md §8 :
-- TDOE = (actionnées / émises_règles_actives) * (1 - fautes / actionnées)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW tdoe_by_tenant AS
SELECT
    sre.tenant_id,
    COUNT(*) FILTER (WHERE sre.evaluation_result = 'SIGNAL_EMITTED')     AS emitted_count,
    COUNT(*) FILTER (WHERE sre.evaluation_result = 'SIGNAL_EMITTED'
                      AND sre.signal_id IN (
                          SELECT id FROM decision_recommendations
                          WHERE status IN ('APPROVED', 'EXECUTED')
                      ))                                                  AS actioned_count,
    COUNT(DISTINCT ofl.id)                                               AS fault_count,
    NOW()                                                                AS computed_at
FROM signal_rule_executions sre
LEFT JOIN operational_fault_ledger ofl
    ON ofl.tenant_id = sre.tenant_id
   AND ofl.reported_at >= NOW() - INTERVAL '365 days'
WHERE sre.evaluation_timestamp >= NOW() - INTERVAL '365 days'
GROUP BY sre.tenant_id;

GRANT SELECT ON tdoe_by_tenant TO df_tenant_role, df_runtime_app;

-- ---------------------------------------------------------------------------
-- Commentaires d'audit
-- ---------------------------------------------------------------------------
COMMENT ON TABLE signal_rule_executions IS
    'Historique immuable append-only de chaque évaluation du Decision Engine. '
    'Conformément à AGENTS.md §8.1 — Rule Manifest & Gate 2. '
    'tenant_id nullable pour évaluations systèmes globales (R1 safety).';

COMMENT ON TABLE operational_fault_ledger IS
    'Registre des fautes opérationnelles validées pour calcul TDOE. '
    'Une faute est une décision arbitrée dont l''exécution a démontré une erreur '
    '(immobilisation infondée, fausse alerte vol, panne évitable ignorée).';

COMMENT ON VIEW tdoe_by_tenant IS
    'Vue TDOE (Taux de Décisions Opposables Exécutées sans Faute) par tenant. '
    'Cible pilote : TDOE >= 0.75. Alerte critique : TDOE < 0.50 avec >= 10 émissions.';

COMMIT;
