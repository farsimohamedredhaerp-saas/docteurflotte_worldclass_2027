-- =============================================================================
-- Migration 35 : Gate 1 — Data & Evidence Persistence (Zero RAM-Only State)
-- =============================================================================
-- 1. Persistance PostgreSQL des rapports DVIR (dvir_reports)
-- 2. Persistance PostgreSQL des PV juridiques CUSUM (cusum_audit_reports)
-- 3. Persistance PostgreSQL des états machine J1939 T04 (j1939_idle_state)
-- 4. Persistance PostgreSQL des brouillons IA Draft-Commit (ai_action_drafts)
-- 5. Store normalisé de preuves opérationnelles (operational_evidence)
-- 6. Quarantaine télémétrique (telemetry_quarantine)
-- 7. ENABLE + FORCE ROW LEVEL SECURITY sur 100% des tables créées
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Rapports DVIR (Store-and-Forward + Consignation Atelier)
CREATE TABLE IF NOT EXISTS dvir_reports (
  id VARCHAR(120) PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  asset_id VARCHAR(120) NOT NULL,
  asset_code VARCHAR(80),
  asset_name VARCHAR(255),
  driver_id VARCHAR(120) NOT NULL,
  driver_name VARCHAR(255) NOT NULL,
  inspection_type VARCHAR(40) NOT NULL,
  is_compliant BOOLEAN NOT NULL DEFAULT TRUE,
  has_critical_failures BOOLEAN NOT NULL DEFAULT FALSE,
  odometer_km NUMERIC(12, 2),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  signature_data_url TEXT,
  generated_work_order_id VARCHAR(120),
  submitted_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  resolved_by_work_order_id VARCHAR(120),
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_dvir_tenant_asset_submitted UNIQUE (tenant_id, asset_id, submitted_at)
);

CREATE INDEX IF NOT EXISTS idx_dvir_reports_tenant_submitted
  ON dvir_reports(tenant_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_dvir_reports_tenant_asset_crit
  ON dvir_reports(tenant_id, asset_id, has_critical_failures, submitted_at DESC);

-- 2. Procès-Verbaux Juridiques Bilingues CUSUM
CREATE TABLE IF NOT EXISTS cusum_audit_reports (
  report_id VARCHAR(120) PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_id VARCHAR(120) NOT NULL,
  vehicle_id VARCHAR(120) NOT NULL,
  vehicle_plate VARCHAR(80) NOT NULL,
  qualification VARCHAR(80) NOT NULL,
  confidence_score NUMERIC(6, 4) NOT NULL,
  status VARCHAR(60) NOT NULL,
  direct_loss_dzd NUMERIC(14, 2) NOT NULL DEFAULT 0,
  corrected_net_drop_liters NUMERIC(12, 3) NOT NULL DEFAULT 0,
  french_report JSONB NOT NULL,
  arabic_report JSONB NOT NULL,
  pre_computed_graph JSONB NOT NULL,
  hmac_signature VARCHAR(64) NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cusum_audit_reports_tenant_gen
  ON cusum_audit_reports(tenant_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cusum_audit_reports_vehicle
  ON cusum_audit_reports(tenant_id, vehicle_id);

-- 3. État Machine J1939 (RULE_T04_IDLE_WASTE - L2 Durable Backup sous Redis L1)
CREATE TABLE IF NOT EXISTS j1939_idle_state (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  asset_id VARCHAR(120) NOT NULL,
  current_state VARCHAR(40) NOT NULL,
  state_entered_ts BIGINT NOT NULL,
  last_event_ts BIGINT NOT NULL,
  consecutive_violations INT NOT NULL DEFAULT 0,
  duration_sec INT NOT NULL DEFAULT 0,
  alert BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, asset_id)
);

-- 4. Brouillons d'Actions IA (Human-in-the-Loop Draft-Commit + SoD)
CREATE TABLE IF NOT EXISTS ai_action_drafts (
  draft_id VARCHAR(64) PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  tool_name VARCHAR(80) NOT NULL,
  payload JSONB NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'PENDING_APPROVAL'
    CHECK (status IN ('PENDING_APPROVAL', 'COMMITTED', 'REJECTED', 'EXPIRED')),
  operator_id VARCHAR(255) NOT NULL,
  approved_by VARCHAR(255),
  approved_at TIMESTAMPTZ,
  rejected_by VARCHAR(255),
  rejected_reason TEXT,
  execution_receipt JSONB,
  ui_summary_card JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_action_drafts_tenant_status
  ON ai_action_drafts(tenant_id, status, created_at DESC);

-- 4b. Extension de reg_pack pour persistance complète du RegulatoryStudioService
ALTER TABLE IF EXISTS reg_pack
  ADD COLUMN IF NOT EXISTS definition_json JSONB;

-- 5. Store Normalisé des Preuves Opérationnelles (Stage 02)
CREATE TABLE IF NOT EXISTS operational_evidence (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  source_type VARCHAR(60) NOT NULL,
  source_record_id VARCHAR(120) NOT NULL,
  asset_id VARCHAR(120),
  event_id VARCHAR(120),
  evidence_type VARCHAR(80) NOT NULL,
  evidence_level VARCHAR(40) NOT NULL
    CHECK (evidence_level IN (
      'P1_LEGAL_OFFICIAL',
      'P2_DETERMINISTIC_PROOF',
      'P3_FIELD_DOCUMENT',
      'P4_MANUAL_ENTRY',
      'P5_HEURISTIC_AI'
    )),
  original_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  unit VARCHAR(40),
  context JSONB NOT NULL DEFAULT '{}'::jsonb,
  observed_at TIMESTAMPTZ NOT NULL,
  validation_status VARCHAR(40) NOT NULL DEFAULT 'RAW'
    CHECK (validation_status IN (
      'RAW',
      'VALIDATED',
      'VERIFIED',
      'CONTRADICTORY',
      'STALE',
      'REJECTED',
      'QUARANTINED'
    )),
  quality_status VARCHAR(40) NOT NULL DEFAULT 'UNKNOWN'
    CHECK (quality_status IN ('HIGH', 'MEDIUM', 'LOW', 'UNRELIABLE', 'STALE', 'UNKNOWN')),
  provenance VARCHAR(120) NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  integrity_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  reviewed_by_user_id UUID,
  reviewed_by_email VARCHAR(255),
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_operational_evidence_source UNIQUE (tenant_id, source_type, source_record_id, evidence_type)
);

CREATE INDEX IF NOT EXISTS idx_operational_evidence_tenant_asset
  ON operational_evidence(tenant_id, asset_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_operational_evidence_status
  ON operational_evidence(tenant_id, validation_status, quality_status);

-- 6. Quarantaine des Trames Télémétriques Invalides, Ambiguës ou Non Appairées
CREATE TABLE IF NOT EXISTS telemetry_quarantine (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  provider VARCHAR(40) NOT NULL,
  external_device_id VARCHAR(120),
  asset_id VARCHAR(120),
  quarantine_reason VARCHAR(120) NOT NULL,
  raw_payload JSONB NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolution_status VARCHAR(40) NOT NULL DEFAULT 'QUARANTINED'
    CHECK (resolution_status IN ('QUARANTINED', 'REPROCESSED', 'DISCARDED')),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_telemetry_quarantine_tenant_received
  ON telemetry_quarantine(tenant_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_quarantine_device
  ON telemetry_quarantine(provider, external_device_id, received_at DESC);

-- 7. Activation & Imposition Stricte RLS sur toutes les nouvelles tables Gate 1
ALTER TABLE dvir_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE dvir_reports FORCE ROW LEVEL SECURITY;

ALTER TABLE cusum_audit_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE cusum_audit_reports FORCE ROW LEVEL SECURITY;

ALTER TABLE j1939_idle_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE j1939_idle_state FORCE ROW LEVEL SECURITY;

ALTER TABLE ai_action_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_action_drafts FORCE ROW LEVEL SECURITY;

ALTER TABLE operational_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_evidence FORCE ROW LEVEL SECURITY;

ALTER TABLE telemetry_quarantine ENABLE ROW LEVEL SECURITY;
ALTER TABLE telemetry_quarantine FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
  strict_tables TEXT[] := ARRAY[
    'dvir_reports',
    'cusum_audit_reports',
    'j1939_idle_state',
    'ai_action_drafts',
    'operational_evidence'
  ];
  strict_policies TEXT[] := ARRAY[
    'tenant_isolation_dvir_reports',
    'tenant_isolation_cusum_audit_reports',
    'tenant_isolation_j1939_idle_state',
    'tenant_isolation_ai_action_drafts',
    'tenant_isolation_operational_evidence'
  ];
  i INTEGER;
BEGIN
  FOR i IN 1..array_length(strict_tables, 1) LOOP
    tbl := strict_tables[i];
    pol := strict_policies[i];
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol, tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I
       USING (
         tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
         OR (CURRENT_USER <> ''df_tenant_role'' AND current_setting(''app.system_context'', true) = ''true'')
       )
       WITH CHECK (
         tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
         OR (CURRENT_USER <> ''df_tenant_role'' AND current_setting(''app.system_context'', true) = ''true'')
       )',
      pol,
      tbl
    );
  END LOOP;

  DROP POLICY IF EXISTS tenant_isolation_telemetry_quarantine ON public.telemetry_quarantine;
  CREATE POLICY tenant_isolation_telemetry_quarantine ON public.telemetry_quarantine
    USING (
      (tenant_id IS NOT NULL AND tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
      OR (CURRENT_USER <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
    )
    WITH CHECK (
      (tenant_id IS NOT NULL AND tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
      OR (CURRENT_USER <> 'df_tenant_role' AND current_setting('app.system_context', true) = 'true')
    );
END $$;
