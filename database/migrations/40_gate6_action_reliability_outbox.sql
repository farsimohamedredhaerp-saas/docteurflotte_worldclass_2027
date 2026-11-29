-- =============================================================================
-- Migration 40 : Gate 6 — Action Reliability, Explicit Action Lifecycle &
--                Transactional Outbox with Retries, Idempotency & DLQ
--
-- OBJECTIF :
--   1. Rendre explicite le cycle de vie des actions opérationnelles :
--      REQUESTED -> AUTHORIZED -> DISPATCHED -> IN_PROGRESS -> EXECUTED -> VERIFIED
--   2. Fournir un Transactional Outbox fiable (idempotency_key unique, retries
--      exponentiels, verrouillage SKIP LOCKED, Dead Letter Queue, monitoring).
--   3. Appliquer FORCE ROW LEVEL SECURITY sur 100% des tables avec df_tenant_role.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. TABLE : operational_actions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS operational_actions (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_code                 TEXT NOT NULL UNIQUE,
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    action_type                 TEXT NOT NULL,
    title_fr                    TEXT NOT NULL,
    description_fr              TEXT,
    status                      TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN (
                                    'REQUESTED',
                                    'AUTHORIZED',
                                    'DISPATCHED',
                                    'IN_PROGRESS',
                                    'EXECUTED',
                                    'VERIFIED',
                                    'FAILED',
                                    'CANCELLED'
                                )),
    asset_id                    UUID REFERENCES assets(id) ON DELETE SET NULL,
    control_case_id             UUID REFERENCES control_cases(id) ON DELETE SET NULL,
    decision_id                 UUID REFERENCES decision_recommendations(id) ON DELETE SET NULL,
    work_order_id               UUID REFERENCES work_orders(id) ON DELETE SET NULL,

    requested_by_user_id        UUID,
    requested_by_email          TEXT,
    requested_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    authorized_by_user_id       UUID,
    authorized_by_email         TEXT,
    authorized_at               TIMESTAMPTZ,

    dispatched_at               TIMESTAMPTZ,
    started_at                  TIMESTAMPTZ,

    executed_by_user_id         UUID,
    executed_by_email           TEXT,
    executed_at                 TIMESTAMPTZ,
    execution_evidence_refs     JSONB NOT NULL DEFAULT '[]',

    verified_by_user_id         UUID,
    verified_by_email           TEXT,
    verified_at                 TIMESTAMPTZ,
    verification_evidence_refs  JSONB NOT NULL DEFAULT '[]',

    failure_reason              TEXT,
    metadata                    JSONB NOT NULL DEFAULT '{}',
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_oa_tenant_status
    ON operational_actions (tenant_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_oa_work_order
    ON operational_actions (work_order_id)
    WHERE work_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_oa_decision
    ON operational_actions (decision_id)
    WHERE decision_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. TABLE : action_state_history (append-only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS action_state_history (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    action_id                   UUID NOT NULL REFERENCES operational_actions(id) ON DELETE CASCADE,
    previous_status             TEXT,
    new_status                  TEXT NOT NULL,
    business_event_ref          TEXT,
    actor_user_id               UUID,
    actor_email                 TEXT,
    evidence_refs               JSONB NOT NULL DEFAULT '[]',
    note_fr                     TEXT NOT NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ash_action_time
    ON action_state_history (action_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 3. TABLE : operational_outbox_events
-- Outbox transactionnel fiable (idempotent, retries, SKIP LOCKED, DLQ).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS operational_outbox_events (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    idempotency_key             TEXT NOT NULL,
    aggregate_type              TEXT NOT NULL,
    aggregate_id                UUID,
    event_type                  TEXT NOT NULL,
    payload                     JSONB NOT NULL DEFAULT '{}',
    status                      TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN (
                                    'PENDING',
                                    'PROCESSING',
                                    'PUBLISHED',
                                    'RETRY_SCHEDULED',
                                    'DEAD_LETTER'
                                )),
    attempts                    INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    max_attempts                INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts >= 1),
    next_attempt_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    locked_at                   TIMESTAMPTZ,
    locked_by                   TEXT,
    last_error                  TEXT,
    published_at                TIMESTAMPTZ,
    dead_lettered_at            TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_outbox_tenant_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_ooe_pending_due
    ON operational_outbox_events (tenant_id, status, next_attempt_at ASC)
    WHERE status IN ('PENDING', 'RETRY_SCHEDULED');

-- ---------------------------------------------------------------------------
-- 4. TABLE : outbox_dead_letter_queue
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS outbox_dead_letter_queue (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    outbox_event_id             UUID NOT NULL REFERENCES operational_outbox_events(id) ON DELETE CASCADE,
    event_type                  TEXT NOT NULL,
    payload                     JSONB NOT NULL DEFAULT '{}',
    attempts                    INTEGER NOT NULL,
    last_error                  TEXT NOT NULL,
    requeued_at                 TIMESTAMPTZ,
    resolved_at                 TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_odlq_tenant_unresolved
    ON outbox_dead_letter_queue (tenant_id, created_at DESC)
    WHERE resolved_at IS NULL;

-- ---------------------------------------------------------------------------
-- 5. RLS : Isolation multi-tenant stricte (FORCE RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE operational_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_actions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oa_tenant_isolation ON operational_actions;
CREATE POLICY oa_tenant_isolation ON operational_actions
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE action_state_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_state_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ash_tenant_isolation ON action_state_history;
CREATE POLICY ash_tenant_isolation ON action_state_history
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE operational_outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_outbox_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ooe_tenant_isolation ON operational_outbox_events;
CREATE POLICY ooe_tenant_isolation ON operational_outbox_events
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

ALTER TABLE outbox_dead_letter_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbox_dead_letter_queue FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS odlq_tenant_isolation ON outbox_dead_letter_queue;
CREATE POLICY odlq_tenant_isolation ON outbox_dead_letter_queue
    FOR ALL
    TO df_tenant_role
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID);

-- Privilèges applicatifs minimaux
GRANT SELECT, INSERT, UPDATE ON operational_actions TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT ON action_state_history TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON operational_outbox_events TO df_tenant_role, df_runtime_app;
GRANT SELECT, INSERT, UPDATE ON outbox_dead_letter_queue TO df_tenant_role, df_runtime_app;

COMMENT ON TABLE operational_actions IS
    'Actions opérationnelles à cycle de vie explicite REQUESTED->AUTHORIZED->DISPATCHED->IN_PROGRESS->EXECUTED->VERIFIED (Gate 6).';
COMMENT ON TABLE operational_outbox_events IS
    'Transactional Outbox fiable avec idempotence, retries exponentiels et bascule DLQ (Gate 6).';

COMMIT;
