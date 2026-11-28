-- =============================================================================
-- FICHIER : database/migrations/22b_rollback.sql
-- OBJET   : Script de Rollback pour la migration 22b_engine_rules_config_hardening.sql
-- =============================================================================

BEGIN;

-- 1. Suppression du trigger et de la fonction anti-shadowing
DROP TRIGGER IF EXISTS trg_enforce_no_locked_shadowing ON engine_rules_config;
DROP FUNCTION IF EXISTS trg_fn_enforce_no_locked_shadowing();

-- 2. Suppression de la fonction de vérification de chaîne d'audit
DROP FUNCTION IF EXISTS fn_verify_audit_hash_chain(UUID);

-- 3. Suppression des contraintes CHECK contextuelles
ALTER TABLE engine_rules_config
    DROP CONSTRAINT IF EXISTS chk_asset_requires_tenant,
    DROP CONSTRAINT IF EXISTS chk_vehicle_model_requires_tenant,
    DROP CONSTRAINT IF EXISTS chk_cargo_type_requires_tenant,
    DROP CONSTRAINT IF EXISTS chk_part_category_requires_tenant;

-- 4. Suppression de la table d'audit
DROP TABLE IF EXISTS engine_rules_audit_ledger CASCADE;

-- 5. Suppression des colonnes contextuelles ajoutées par la migration 22b
ALTER TABLE engine_rules_config
    DROP COLUMN IF EXISTS asset_id,
    DROP COLUMN IF EXISTS vehicle_model,
    DROP COLUMN IF EXISTS cargo_type,
    DROP COLUMN IF EXISTS part_category,
    DROP COLUMN IF EXISTS activity_pack,
    DROP COLUMN IF EXISTS wilaya_code,
    DROP COLUMN IF EXISTS scope_priority,
    DROP COLUMN IF EXISTS valid_from,
    DROP COLUMN IF EXISTS valid_to,
    DROP COLUMN IF EXISTS recorded_at,
    DROP COLUMN IF EXISTS superseded_at;

COMMIT;

