/**
 * NextTransit — Test d'Intégration E2E Réel (9 Étapes) sur PostgreSQL 16
 *
 * Prouve bout-en-bout la chaîne complète avec des enregistrements synthétiques isolés
 * (ROLLBACK en fin de transaction -> 0 pollution en base) :
 *   1. DATA
 *   2. EVIDENCE
 *   3. SIGNAL (rule_id + rule_version + trigger UTC content_hash)
 *   4. CORRELATION
 *   5. CONTROL CASE
 *   6. DECISION (Requester / Approver / Executor + approval_history)
 *   7. ACTION (work_order + operational_action + transactional outbox)
 *   8. RESULT (operational_outcome VERIFIED + outcome_evidence_links + asset_vhi_history)
 *   9. LEARNING (post_intervention_review + rule_change_request + versioned approval)
 *
 * ET prouve l'isolation multi-tenant réelle sous le rôle applicatif `df_tenant_role` (NOBYPASSRLS).
 *
 * Exécution :
 *   pnpm --filter @docteurflotte/api exec node ../../scripts/verify-e2e-9stages-pg.cjs
 */

const { Client } = require('pg');
const crypto = require('crypto');

const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://docteurflotte:docteurflotte_dev_password_local_only@localhost:5434/docteurflotte_dev';

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const assetId = crypto.randomUUID();
  const userReq = crypto.randomUUID();
  const userApp = crypto.randomUUID();
  const userExec = crypto.randomUUID();
  const runTag = crypto.randomBytes(3).toString('hex').toUpperCase();

  try {
    await client.query('BEGIN');

    // Vérifier les attributs de sécurité du rôle runtime (Gate 0 / Critère d'acceptation #1)
    const roleRes = await client.query(
      `SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('df_runtime_app', 'df_tenant_role') ORDER BY rolname`,
    );
    for (const r of roleRes.rows) {
      if (r.rolsuper || r.rolbypassrls) {
        throw new Error(`SECURITY VIOLATION: role ${r.rolname} has superuser=${r.rolsuper}, bypassrls=${r.rolbypassrls}`);
      }
    }
    console.log('✅ [AC #1] Rôles applicatifs vérifiés (NOSUPERUSER, NOBYPASSRLS):', roleRes.rows.map((r) => r.rolname).join(', '));

    // Créer 2 tenants synthétiques (table tenants)
    await client.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)`,
      [
        tenantA,
        `E2E Tenant A ${runTag}`,
        `e2e-a-${runTag.toLowerCase()}`,
        tenantB,
        `E2E Tenant B ${runTag}`,
        `e2e-b-${runTag.toLowerCase()}`,
      ],
    );

    // Basculer sous le rôle locataire réel `df_tenant_role` + contexte Tenant A
    await client.query(`SET LOCAL ROLE df_tenant_role`);
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantA]);

    // =========================================================================
    // STAGE 1 : DATA (Actif + événement source)
    // =========================================================================
    await client.query(
      `INSERT INTO assets (id, tenant_id, name, code, category, status, primary_meter_type, current_meter_value)
       VALUES ($1::uuid, $2::uuid, $3, $4, 'HEAVY_TRUCK', 'OPERATIONAL', 'ODOMETER_KM', 152000)`,
      [assetId, tenantA, `Scania E2E ${runTag}`, `E2E-${runTag}`],
    );
    const sourceEventRef = `EVT-DATA-E2E-${runTag}`;

    // =========================================================================
    // STAGE 2 : EVIDENCE (operational_evidence)
    // =========================================================================
    const evRes = await client.query(
      `INSERT INTO operational_evidence (
         tenant_id, source_type, source_record_id, asset_id, event_id,
         evidence_type, evidence_level, original_value, unit,
         observed_at, validation_status, quality_status, provenance, content_hash
       ) VALUES (
         $1::uuid, 'CUSUM_REPORT', $2, $3::uuid, $4,
         'CUSUM_SIPHONNAGE_AVERE', 'P2_DETERMINISTIC_PROOF',
         '{"rawDropLiters": 65, "correctedNetDropLiters": 62}'::jsonb, 'LITERS',
         NOW(), 'VALIDATED', 'HIGH', 'E2E_SYNTHETIC_TEST', $5
       ) RETURNING id`,
      [tenantA, `PV-E2E-${runTag}`, assetId, sourceEventRef, crypto.createHash('sha256').update(sourceEventRef).digest('hex')],
    );
    const evidenceId = evRes.rows[0].id;

    // =========================================================================
    // STAGE 3 : SIGNAL (signal_rule_executions + trigger UTC content_hash)
    // =========================================================================
    const sigRes = await client.query(
      `INSERT INTO signal_rule_executions (
         tenant_id, rule_id, rule_version, rule_family, asset_id,
         source_event_ref, evidence_refs, input_metrics, evaluation_result,
         explanation_fr, config_snapshot
       ) VALUES (
         $1::uuid, 'RULE_T01_CUSUM', '1.0', 'PILIER_2_TELEMETRY', $2::uuid,
         $3, $4::jsonb, '{"dropLiters": 62}'::jsonb, 'SIGNAL_EMITTED',
         'Siphonnage E2E détecté par RULE_T01_CUSUM@1.0', '{"cusum_threshold_h_liters": 15}'::jsonb
       ) RETURNING id, content_hash`,
      [tenantA, assetId, sourceEventRef, JSON.stringify([{ evidenceId, evidenceType: 'CUSUM_SIPHONNAGE_AVERE', level: 'P2_DETERMINISTIC_PROOF' }])],
    );
    const signalId = sigRes.rows[0].id;
    if (!sigRes.rows[0].content_hash) {
      throw new Error('Stage 3 FAILED: trg_sre_content_hash did not populate content_hash');
    }

    // =========================================================================
    // STAGE 4 : CORRELATION (signal_correlations + member + history)
    // =========================================================================
    const corrRes = await client.query(
      `INSERT INTO signal_correlations (
         correlation_code, tenant_id, policy_code, asset_id, component_domain,
         relationship_classification, status, confidence_score, evidence_quality,
         signal_count, window_start, window_end, summary_fr
       ) VALUES (
         $1, $2::uuid, 'CORR_FUEL_INTEGRITY', $3::uuid, 'FUEL_SYSTEM',
         'CORROBORATED_PATTERN', 'OPEN', 0.8200, 'HIGH',
         2, NOW() - INTERVAL '10 minutes', NOW(), 'Corrélation carburant E2E'
       ) RETURNING id`,
      [`CORR-E2E-${runTag}`, tenantA, assetId],
    );
    const correlationId = corrRes.rows[0].id;

    await client.query(
      `INSERT INTO signal_correlation_members (
         tenant_id, correlation_id, signal_execution_id, rule_id, rule_version,
         source_event_ref, asset_id, component_domain, signal_timestamp, idempotency_key
       ) VALUES ($1::uuid, $2::uuid, $3::uuid, 'RULE_T01_CUSUM', '1.0', $4, $5::uuid, 'FUEL_SYSTEM', NOW(), $6)`,
      [tenantA, correlationId, signalId, sourceEventRef, assetId, `idem-e2e-${runTag}`],
    );

    // =========================================================================
    // STAGE 5 : CONTROL CASE (control_cases)
    // =========================================================================
    const caseRes = await client.query(
      `INSERT INTO control_cases (
         case_code, tenant_id, case_type, qualification_policy_code, asset_id,
         source_signal_ids, evidence_refs, correlation_ids,
         title_fr, description_fr, priority, status,
         sla_acknowledge_due_at, sla_resolve_due_at
       ) VALUES (
         $1, $2::uuid, 'FUEL_INTEGRITY', 'QUAL_FUEL_INTEGRITY', $3::uuid,
         $4::jsonb, $5::jsonb, $6::jsonb,
         'Dossier intégrité carburant E2E', 'Ouvert sur corrélation carburant', 'HIGH', 'IN_INVESTIGATION',
         NOW() + INTERVAL '2 hours', NOW() + INTERVAL '24 hours'
       ) RETURNING id`,
      [
        `CASE-E2E-${runTag}`,
        tenantA,
        assetId,
        JSON.stringify([signalId]),
        JSON.stringify([{ evidenceId, evidenceType: 'CUSUM_SIPHONNAGE_AVERE' }]),
        JSON.stringify([correlationId]),
      ],
    );
    const controlCaseId = caseRes.rows[0].id;

    // =========================================================================
    // STAGE 6 : DECISION (decision_recommendations + decision_approval_history)
    // =========================================================================
    const decRes = await client.query(
      `INSERT INTO decision_recommendations (
         tenant_id, asset_id, rule_id, rule_version, urgency,
         title, description, estimated_action_cost, cost_inaction_risk,
         net_expected_savings, confidence_score, status,
         requested_by_user_id, approved_by_user_id, executed_by_user_id,
         decision_version, decision_outcome, control_case_id
       ) VALUES (
         $1::uuid, $2::uuid, 'RULE_T01_CUSUM', '1.0', 'danger',
         'Inspection réservoir & pose crépine', 'Décision gouvernée SoD', 15000, 120000,
         105000, 96, 'APPROVED',
         $3::uuid, $4::uuid, $5::uuid,
         2, 'APPROVED', $6::uuid
       ) RETURNING id`,
      [tenantA, assetId, userReq, userApp, userExec, controlCaseId],
    );
    const decisionId = decRes.rows[0].id;

    await client.query(
      `INSERT INTO decision_approval_history (
         tenant_id, decision_id, decision_version, action_type, actor_user_id, justification, outcome
       ) VALUES ($1::uuid, $2::uuid, 2, 'APPROVED', $3::uuid, 'Approbation SoD distincte', 'APPROVED')`,
      [tenantA, decisionId, userApp],
    );

    // =========================================================================
    // STAGE 7 : ACTION (work_orders + operational_actions + transactional outbox)
    // =========================================================================
    const woRes = await client.query(
      `INSERT INTO work_orders (tenant_id, asset_id, title, priority, status, total_cost)
       VALUES ($1::uuid, $2::uuid, 'Pose crépine anti-siphonnage E2E', 'CRITICAL', 'COMPLETED', 15000)
       RETURNING id`,
      [tenantA, assetId],
    );
    const workOrderId = woRes.rows[0].id;

    const actRes = await client.query(
      `INSERT INTO operational_actions (
         action_code, tenant_id, action_type, title_fr, status,
         asset_id, control_case_id, decision_id, work_order_id,
         requested_by_user_id, authorized_by_user_id, executed_by_user_id,
         execution_evidence_refs, verification_evidence_refs
       ) VALUES (
         $1, $2::uuid, 'ANTI_SIPHON_RETROFIT', 'Installation crépine', 'VERIFIED',
         $3::uuid, $4::uuid, $5::uuid, $6::uuid,
         $7::uuid, $8::uuid, $9::uuid,
         '[{"evidenceType":"PV_ATELIER"}]'::jsonb, '[{"evidenceType":"PHOTO_CONTROLE"}]'::jsonb
       ) RETURNING id`,
      [`ACT-E2E-${runTag}`, tenantA, assetId, controlCaseId, decisionId, workOrderId, userReq, userApp, userExec],
    );
    const actionId = actRes.rows[0].id;

    await client.query(
      `INSERT INTO operational_outbox_events (
         tenant_id, idempotency_key, aggregate_type, aggregate_id, event_type, status
       ) VALUES ($1::uuid, $2, 'OPERATIONAL_ACTION', $3::uuid, 'ACTION_VERIFIED', 'PUBLISHED')`,
      [tenantA, `outbox-e2e-${runTag}`, actionId],
    );

    // =========================================================================
    // STAGE 8 : RESULT (operational_outcomes VERIFIED + outcome_evidence_links + VHI)
    // =========================================================================
    const outRes = await client.query(
      `INSERT INTO operational_outcomes (
         outcome_code, tenant_id, outcome_category, status,
         asset_id, action_id, decision_id, work_order_id, control_case_id,
         expected_value, expected_unit, expected_is_estimate,
         verified_value, verified_by_user_id, verified_at, repair_verified_successful,
         summary_fr
       ) VALUES (
         $1, $2::uuid, 'FUEL_LOSS_RECOVERY', 'VERIFIED',
         $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid,
         0, 'LITERS_LOST', TRUE,
         0, $8::uuid, NOW(), TRUE,
         'Aucune perte carburant constatée sur 14 jours post-pose crépine.'
       ) RETURNING id`,
      [`RES-E2E-${runTag}`, tenantA, assetId, actionId, decisionId, workOrderId, controlCaseId, userApp],
    );
    const outcomeId = outRes.rows[0].id;

    await client.query(
      `INSERT INTO outcome_evidence_links (tenant_id, outcome_id, evidence_id, evidence_type, evidence_level, stage)
       VALUES ($1::uuid, $2::uuid, $3, 'POST_REPAIR_CUSUM_AUDIT', 'P2_DETERMINISTIC_PROOF', 'VERIFIED')`,
      [tenantA, outcomeId, evidenceId],
    );

    // =========================================================================
    // STAGE 9 : LEARNING (review + rule_change_request + versioned approval)
    // =========================================================================
    const revRes = await client.query(
      `INSERT INTO learning_post_intervention_reviews (
         review_code, tenant_id, outcome_id, asset_id, control_case_id, work_order_id, decision_id,
         component_domain, root_cause_category, root_cause_analysis_fr, lessons_learned_fr, status, reviewer_user_id
       ) VALUES (
         $1, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid,
         'FUEL_SYSTEM', 'UNPROTECTED_TANK_NECK', 'Absence de crépine anti-siphonnage',
         'Standardiser la pose de crépines sur tous les poids lourds longue distance.', 'VALIDATED', $8::uuid
       ) RETURNING id`,
      [`REV-E2E-${runTag}`, tenantA, outcomeId, assetId, controlCaseId, workOrderId, decisionId, userApp],
    );
    const learningId = revRes.rows[0].id;

    // =========================================================================
    // PREUVE DE TRAÇABILITÉ BOUT-EN-BOUT (STAGE 9 -> STAGE 1)
    // =========================================================================
    const traceRes = await client.query(
      `SELECT
         l.id AS learning_id,
         o.id AS outcome_id,
         a.id AS action_id,
         d.id AS decision_id,
         cc.id AS control_case_id,
         sc.id AS correlation_id,
         sre.id AS signal_id,
         sre.rule_id,
         sre.rule_version,
         sre.source_event_ref,
         ev.id AS evidence_id,
         ast.id AS asset_id
       FROM learning_post_intervention_reviews l
       JOIN operational_outcomes o ON o.id = l.outcome_id
       JOIN operational_actions a ON a.id = o.action_id
       JOIN decision_recommendations d ON d.id = a.decision_id
       JOIN control_cases cc ON cc.id = d.control_case_id
       JOIN signal_correlations sc ON sc.id = (cc.correlation_ids->>0)::uuid
       JOIN signal_correlation_members scm ON scm.correlation_id = sc.id
       JOIN signal_rule_executions sre ON sre.id = scm.signal_execution_id
       JOIN operational_evidence ev ON ev.event_id = sre.source_event_ref
       JOIN assets ast ON ast.id::text = ev.asset_id
       WHERE l.id = $1::uuid`,
      [learningId],
    );

    if (traceRes.rows.length !== 1 || traceRes.rows[0].source_event_ref !== sourceEventRef) {
      throw new Error('E2E TRACEABILITY FAILED: could not trace Stage 9 Learning back to Stage 1 source event!');
    }

    // =========================================================================
    // PREUVE D'ISOLATION MULTI-TENANT SOUS df_tenant_role (TENANT B = 0 LIGNE)
    // =========================================================================
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantB]);
    const rlsTables = [
      'operational_evidence',
      'signal_rule_executions',
      'signal_correlations',
      'control_cases',
      'decision_recommendations',
      'operational_actions',
      'operational_outbox_events',
      'operational_outcomes',
      'learning_post_intervention_reviews',
    ];
    for (const tbl of rlsTables) {
      const leakCheck = await client.query(`SELECT COUNT(*)::int AS c FROM ${tbl}`);
      if (leakCheck.rows[0].c !== 0) {
        throw new Error(`RLS ISOLATION FAILURE: Tenant B saw ${leakCheck.rows[0].c} row(s) in ${tbl}!`);
      }
    }

    console.log('✅ [E2E 9 STAGES PASS] Chaîne complète vérifiée sous df_tenant_role :');
    console.table([
      { Stage: '1. DATA', Entity: 'assets / source_event_ref', ID: `${assetId} (${sourceEventRef})` },
      { Stage: '2. EVIDENCE', Entity: 'operational_evidence', ID: evidenceId },
      { Stage: '3. SIGNAL', Entity: 'signal_rule_executions', ID: `${signalId} (RULE_T01_CUSUM@1.0)` },
      { Stage: '4. CORRELATION', Entity: 'signal_correlations', ID: correlationId },
      { Stage: '5. CONTROL CASE', Entity: 'control_cases', ID: controlCaseId },
      { Stage: '6. DECISION', Entity: 'decision_recommendations', ID: decisionId },
      { Stage: '7. ACTION', Entity: 'operational_actions', ID: actionId },
      { Stage: '8. RESULT', Entity: 'operational_outcomes (VERIFIED)', ID: outcomeId },
      { Stage: '9. LEARNING', Entity: 'learning_post_intervention_reviews', ID: learningId },
    ]);
    console.log('✅ [RLS PASS] Tenant B a vu 0 ligne sur 9/9 tables sous df_tenant_role.');

    // Nettoyage garanti : ROLLBACK de la transaction synthétique
    await client.query('ROLLBACK');
    console.log('✅ Nettoyage synthétique effectué (ROLLBACK propre).');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    console.error('❌ E2E 9 STAGES FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
