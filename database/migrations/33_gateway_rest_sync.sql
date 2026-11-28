-- Migration 33 : Synchronisation REST bidirectionnelle des boîtiers (Traccar Self-Hosted & Flespi)
-- Ajoute le stockage chiffré (AES-256-GCM) des identifiants API sortants et le suivi de synchronisation.

ALTER TABLE platform_telematics_gateways
  ADD COLUMN IF NOT EXISTS rest_sync_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS rest_api_token_enc TEXT,
  ADD COLUMN IF NOT EXISTS rest_api_token_hint VARCHAR(32),
  ADD COLUMN IF NOT EXISTS rest_api_username VARCHAR(150),
  ADD COLUMN IF NOT EXISTS flespi_default_device_type_id INTEGER,
  ADD COLUMN IF NOT EXISTS flespi_channel_id INTEGER,
  ADD COLUMN IF NOT EXISTS flespi_stream_id INTEGER,
  ADD COLUMN IF NOT EXISTS last_sync_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_sync_status VARCHAR(50),
  ADD COLUMN IF NOT EXISTS last_sync_summary TEXT;

