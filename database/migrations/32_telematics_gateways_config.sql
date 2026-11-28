-- =============================================================================
-- FICHIER : database/migrations/32_telematics_gateways_config.sql
-- OBJET   : Configuration dynamique SuperAdmin des passerelles télématiques
--           (Traccar Self-Hosted & Flespi) + Déduplication + Tokens Hashés SHA-256
-- =============================================================================

BEGIN;

-- 1. Nettoyage des doublons historiques dans platform_telematics_gateways
--    (conserve la ligne la plus récemment mise à jour pour chaque provider_type)
DELETE FROM platform_telematics_gateways a
USING platform_telematics_gateways b
WHERE a.provider_type = b.provider_type
  AND (
    a.updated_at < b.updated_at
    OR (a.updated_at = b.updated_at AND a.id::text < b.id::text)
  );

-- 2. Contrainte d'unicité sur provider_type pour garantir l'idempotence des migrations
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_platform_telematics_gateways_provider_type'
    ) THEN
        ALTER TABLE platform_telematics_gateways
            ADD CONSTRAINT uq_platform_telematics_gateways_provider_type UNIQUE (provider_type);
    END IF;
END $$;

-- 3. Colonnes de configuration dynamique (sans jamais stocker de secret en clair)
ALTER TABLE platform_telematics_gateways
    ADD COLUMN IF NOT EXISTS ingestion_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS webhook_path VARCHAR(255),
    ADD COLUMN IF NOT EXISTS webhook_token_hash VARCHAR(128),
    ADD COLUMN IF NOT EXISTS webhook_token_hint VARCHAR(32),
    ADD COLUMN IF NOT EXISTS can_decoding_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS ingestion_mode VARCHAR(50) NOT NULL DEFAULT 'GPS_AND_CAN',
    ADD COLUMN IF NOT EXISTS supported_vehicle_profiles JSONB NOT NULL DEFAULT '["HEAVY_TRUCK_J1939","LCV_OBD2","BTP_HYDRAULICS","REEFER_COLD_CHAIN","TANKER_ADR","AGRI_TRACTOR"]'::jsonb,
    ADD COLUMN IF NOT EXISTS notes TEXT;

-- Contrainte de cohérence du mode d'ingestion
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_platform_gateway_ingestion_mode'
    ) THEN
        ALTER TABLE platform_telematics_gateways
            ADD CONSTRAINT chk_platform_gateway_ingestion_mode
            CHECK (ingestion_mode IN ('GPS_ONLY', 'GPS_AND_CAN', 'CAN_PASSIVE'));
    END IF;
END $$;

-- 4. Mise à jour des chemins webhook canoniques et métadonnées par défaut
UPDATE platform_telematics_gateways
SET
    webhook_path = COALESCE(webhook_path, '/api/v1/ingest/webhooks/traccar'),
    protocol_ports = CASE
        WHEN protocol_ports = '5027 (Teltonika), 5001 (Coban), 5093 (Queclink)'
            THEN '5023 (Teltonika), 5055 (OsmAnd/HTTP), 5001 (Coban), 5093 (Queclink)'
        ELSE protocol_ports
    END,
    ingestion_enabled = TRUE,
    can_decoding_enabled = TRUE,
    updated_at = NOW()
WHERE provider_type = 'TRACCAR_SELF_HOSTED';

UPDATE platform_telematics_gateways
SET
    webhook_path = COALESCE(webhook_path, '/api/v1/ingest/webhooks/flespi'),
    ingestion_enabled = TRUE,
    can_decoding_enabled = TRUE,
    updated_at = NOW()
WHERE provider_type = 'FLESPI_FAILOVER';

-- Garantir la présence des 2 passerelles si base vierge
INSERT INTO platform_telematics_gateways (
    name, provider_type, endpoint_url, api_port, protocol_ports, health_status,
    is_active_gateway, ingestion_enabled, webhook_path, can_decoding_enabled, ingestion_mode,
    max_packets_per_sec, current_latency_ms
) VALUES
(
    'Traccar Self-Hosted (Cluster National)',
    'TRACCAR_SELF_HOSTED',
    'http://localhost',
    8085,
    '5023 (Teltonika), 5055 (OsmAnd/HTTP), 5001 (Coban), 5093 (Queclink)',
    'HEALTHY',
    TRUE,
    TRUE,
    '/api/v1/ingest/webhooks/traccar',
    TRUE,
    'GPS_AND_CAN',
    8000,
    8
),
(
    'Flespi Cloud / Stream HTTP (Zéro PII)',
    'FLESPI_FAILOVER',
    'https://flespi.io/gw',
    443,
    'HTTP Stream POST JSON ([...] / messages)',
    'HEALTHY',
    FALSE,
    TRUE,
    '/api/v1/ingest/webhooks/flespi',
    TRUE,
    'GPS_AND_CAN',
    2500,
    24
)
ON CONFLICT (provider_type) DO NOTHING;

COMMIT;

