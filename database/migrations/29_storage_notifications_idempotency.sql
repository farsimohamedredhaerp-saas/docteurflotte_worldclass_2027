-- =============================================================================
-- FICHIER : database/migrations/29_storage_notifications_idempotency.sql
-- OBJET   : Idempotence télématique DB, Stockage MinIO/S3 & Journal Notifications
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS telemetry_ingestion_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    vehicle_id UUID,
    provider VARCHAR(32) NOT NULL,
    external_device_id VARCHAR(128) NOT NULL,
    event_id VARCHAR(192) NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_telemetry_ingestion_receipt UNIQUE (provider, external_device_id, event_id)
);

CREATE INDEX IF NOT EXISTS idx_telemetry_receipts_tenant_time
    ON telemetry_ingestion_receipts(tenant_id, received_at DESC);

CREATE TABLE IF NOT EXISTS storage_objects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    bucket VARCHAR(64) NOT NULL,
    object_key VARCHAR(512) NOT NULL UNIQUE,
    original_filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(128) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
    category VARCHAR(64) NOT NULL,
    sha256_hex VARCHAR(64) NOT NULL,
    uploaded_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_storage_objects_tenant_cat
    ON storage_objects(tenant_id, category, created_at DESC);

CREATE TABLE IF NOT EXISTS critical_notifications_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    channel VARCHAR(24) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    recipient VARCHAR(255) NOT NULL,
    subject VARCHAR(255),
    message_body TEXT NOT NULL,
    status VARCHAR(24) NOT NULL,
    provider_message_id VARCHAR(255),
    error_message TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_critical_notifications_tenant_time
    ON critical_notifications_log(tenant_id, created_at DESC);

ALTER TABLE telemetry_ingestion_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE telemetry_ingestion_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE storage_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage_objects FORCE ROW LEVEL SECURITY;
ALTER TABLE critical_notifications_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE critical_notifications_log FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'telemetry_ingestion_receipts' AND policyname = 'tenant_isolation_telemetry_ingestion_receipts'
    ) THEN
        CREATE POLICY tenant_isolation_telemetry_ingestion_receipts ON telemetry_ingestion_receipts
            USING (
                current_setting('app.system_context', true) = 'true'
                OR tenant_id::text = current_setting('app.current_tenant_id', true)
            )
            WITH CHECK (
                current_setting('app.system_context', true) = 'true'
                OR tenant_id::text = current_setting('app.current_tenant_id', true)
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'storage_objects' AND policyname = 'tenant_isolation_storage_objects'
    ) THEN
        CREATE POLICY tenant_isolation_storage_objects ON storage_objects
            USING (
                current_setting('app.system_context', true) = 'true'
                OR tenant_id::text = current_setting('app.current_tenant_id', true)
            )
            WITH CHECK (
                current_setting('app.system_context', true) = 'true'
                OR tenant_id::text = current_setting('app.current_tenant_id', true)
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'critical_notifications_log' AND policyname = 'tenant_isolation_critical_notifications_log'
    ) THEN
        CREATE POLICY tenant_isolation_critical_notifications_log ON critical_notifications_log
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

COMMIT;

