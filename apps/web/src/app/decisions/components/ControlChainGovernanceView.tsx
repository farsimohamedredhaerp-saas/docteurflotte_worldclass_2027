'use client';

import React, { useMemo, useState } from 'react';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import {
  IconActivity,
  IconAlertTriangle,
  IconCheckCircle,
  IconCpu,
  IconDatabase,
  IconLock,
  IconRefreshCw,
  IconShieldCheck,
  IconTrendingUp,
} from '@/components/navigation/TechIcons';
import type { ControlChainSnapshot } from '@/lib/api-control-chain';

type StageFilter =
  | 'ALL'
  | 'EVIDENCE'
  | 'SIGNALS'
  | 'CORRELATIONS'
  | 'CASES'
  | 'ACTIONS'
  | 'OUTCOMES'
  | 'LEARNING';

interface ControlChainGovernanceViewProps {
  snapshot: ControlChainSnapshot | null;
  isLoading: boolean;
  busyActionId: string | null;
  onRefresh: () => void;
  onVerifyEvidence: (evidenceId: string) => void;
  onVerifyCausality: (correlationId: string) => void;
  onTransitionCase: (caseId: string, targetStatus: string) => void;
  onProcessOutbox: () => void;
  onValidateReview: (reviewId: string) => void;
  onDecideRuleChange: (requestId: string, decision: 'APPROVED' | 'REJECTED') => void;
}

export function ControlChainGovernanceView({
  snapshot,
  isLoading,
  busyActionId,
  onRefresh,
  onVerifyEvidence,
  onVerifyCausality,
  onTransitionCase,
  onProcessOutbox,
  onValidateReview,
  onDecideRuleChange,
}: ControlChainGovernanceViewProps) {
  const [stageFilter, setStageFilter] = useState<StageFilter>('ALL');

  const pipelineCounts = useMemo(() => {
    if (!snapshot) {
      return {
        evidence: 0,
        quarantine: 0,
        activeRules: 0,
        executions: 0,
        correlations: 0,
        openCases: 0,
        actions: 0,
        outcomes: 0,
        reviews: 0,
      };
    }
    const openCases = snapshot.controlCases.filter(
      (c) => !['CLOSED', 'CANCELLED'].includes(c.status),
    ).length;
    return {
      evidence: snapshot.evidence.length,
      quarantine: snapshot.quarantine.length,
      activeRules: snapshot.ruleManifest.activeCount,
      executions: snapshot.ruleExecutions.length,
      correlations: snapshot.correlations.length,
      openCases,
      actions: snapshot.actions.length,
      outcomes: snapshot.outcomes.length,
      reviews: snapshot.reviews.length + snapshot.ruleChanges.length,
    };
  }, [snapshot]);

  if (isLoading) {
    return (
      <Card style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--df-text-muted)' }}>
        <IconRefreshCw size={22} className="animate-spin inline mr-2" />
        Chargement de la chaîne de contrôle opposable (Gates 1 &rarr; 8)...
      </Card>
    );
  }

  if (!snapshot) {
    return (
      <Card style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--df-text-secondary)' }}>
        Aucune donnée disponible. Connectez-vous ou activez le mode simulation pour inspecter la chaîne de contrôle.
      </Card>
    );
  }

  const tdoePct = Math.round((snapshot.tdoe.tdoeRatio || 0) * 1000) / 10;
  const showSection = (stage: Exclude<StageFilter, 'ALL'>) =>
    stageFilter === 'ALL' || stageFilter === stage;

  const stages: Array<{ id: StageFilter; step: string; label: string; metric: string }> = [
    { id: 'ALL', step: '01-09', label: 'Vue Globale', metric: `${snapshot.ruleExecutions.length} signaux` },
    { id: 'EVIDENCE', step: '02', label: 'Preuves & Quarantaine', metric: `${pipelineCounts.evidence} / ${pipelineCounts.quarantine}` },
    { id: 'SIGNALS', step: '03', label: 'Règles & TDOE', metric: `${pipelineCounts.activeRules} actives` },
    { id: 'CORRELATIONS', step: '04', label: 'Corrélations', metric: `${pipelineCounts.correlations}` },
    { id: 'CASES', step: '05', label: 'Cas de Contrôle', metric: `${pipelineCounts.openCases} ouverts` },
    { id: 'ACTIONS', step: '07', label: 'Actions & Outbox', metric: `${pipelineCounts.actions}` },
    { id: 'OUTCOMES', step: '08', label: 'Résultats Vérifiés', metric: `${pipelineCounts.outcomes}` },
    { id: 'LEARNING', step: '09', label: 'Apprentissage R18', metric: `${pipelineCounts.reviews}` },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* KPI TDOE & SANTE CHAINE */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '1rem',
        }}
      >
        <Card style={{ padding: '1.1rem', borderLeft: '4px solid var(--df-primary)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Score TDOE (Opposabilité)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', marginTop: '0.35rem' }}>
            <span style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--df-text-main)' }}>
              {tdoePct}%
            </span>
            <Badge variant={snapshot.tdoe.isTargetAchieved ? 'ok' : snapshot.tdoe.isCriticalBreach ? 'danger' : 'warning'}>
              {snapshot.tdoe.isTargetAchieved ? 'Cible ≥ 75%' : 'Sous cible 75%'}
            </Badge>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--df-text-secondary)', marginTop: '0.25rem' }}>
            {snapshot.tdoe.actionedCount}/{snapshot.tdoe.emittedCount} actionnées • {snapshot.tdoe.operationalFaultCount} faute(s)
          </div>
        </Card>

        <Card style={{ padding: '1.1rem', borderLeft: '4px solid var(--df-status-ok)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Rule Manifest Canonique
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--df-text-main)', marginTop: '0.35rem' }}>
            {snapshot.ruleManifest.activeCount} / {snapshot.ruleManifest.total}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--df-text-secondary)', marginTop: '0.25rem' }}>
            Règles actives vérifiées (0 call-site orphelin)
          </div>
        </Card>

        <Card style={{ padding: '1.1rem', borderLeft: '4px solid var(--df-status-warning)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Cas de Contrôle &amp; SLA
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--df-text-main)', marginTop: '0.35rem' }}>
            {pipelineCounts.openCases} ouverts
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--df-text-secondary)', marginTop: '0.25rem' }}>
            {snapshot.controlCases.filter((c) => c.slaBreached).length} SLA dépassé(s) • {snapshot.correlations.length} corrélations
          </div>
        </Card>

        <Card style={{ padding: '1.1rem', borderLeft: '4px solid var(--df-accent-secondary, #0ea5e9)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Outbox Transactionnel &amp; DLQ
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--df-text-main)', marginTop: '0.35rem' }}>
            {snapshot.outboxHealth.publishedCount} publiés
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--df-text-secondary)', marginTop: '0.25rem' }}>
            {snapshot.outboxHealth.pendingCount} en attente • {snapshot.outboxHealth.deadLetterCount} DLQ
          </div>
        </Card>
      </div>

      {/* BARRE PIPELINE 9 ETAPES */}
      <Card style={{ padding: '1rem', background: 'var(--df-bg-surface-2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--df-text-main)' }}>
            CHAÎNE DE CONTRÔLE : DATA &rarr; EVIDENCE &rarr; SIGNAL &rarr; CORRELATION &rarr; CONTROL CASE &rarr; DECISION &rarr; ACTION &rarr; RESULT &rarr; LEARNING
          </span>
          <Button variant="secondary" onClick={onRefresh} style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}>
            <IconRefreshCw size={13} className="inline mr-1" /> Actualiser
          </Button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {stages.map((st) => {
            const active = stageFilter === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(st.id)}
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: 'var(--df-radius-sm)',
                  border: active ? '1px solid var(--df-primary)' : '1px solid var(--df-border-subtle)',
                  background: active ? 'var(--df-primary)' : 'var(--df-bg-surface-1)',
                  color: active ? '#ffffff' : 'var(--df-text-main)',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <span style={{ opacity: 0.75 }}>{st.step}</span>
                <span>{st.label}</span>
                <span style={{ opacity: 0.85, fontSize: '0.7rem' }}>({st.metric})</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* STAGE 02 : PREUVES & QUARANTAINE */}
      {showSection('EVIDENCE') && (
        <Card style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--df-text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <IconDatabase size={16} /> Stage 02 — Preuves Opérationnelles (P1–P5) &amp; Quarantaine Télémétrie
            </h3>
            <Badge variant={snapshot.quarantine.length > 0 ? 'warning' : 'ok'}>
              {snapshot.quarantine.length} en quarantaine
            </Badge>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {snapshot.evidence.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--df-text-muted)' }}>Aucune preuve enregistrée pour ce tenant.</div>
            ) : (
              snapshot.evidence.slice(0, 6).map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    padding: '0.75rem',
                    borderRadius: 'var(--df-radius-sm)',
                    border: '1px solid var(--df-border-subtle)',
                    background: 'var(--df-bg-surface-2)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '1rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.85rem', color: 'var(--df-text-main)' }}>{ev.evidenceType}</strong>
                      <Badge variant={ev.validationStatus === 'VERIFIED' ? 'ok' : ev.validationStatus === 'CONTRADICTORY' ? 'danger' : 'warning'}>
                        {ev.validationStatus}
                      </Badge>
                      <Badge variant="neutral">{ev.evidenceLevel}</Badge>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--df-text-secondary)', marginTop: '0.25rem' }}>
                      {ev.provenance} • SHA-256: <code>{ev.contentHash.slice(0, 14)}...</code>
                    </div>
                  </div>
                  {ev.validationStatus !== 'VERIFIED' && (
                    <Button
                      variant="secondary"
                      disabled={busyActionId === `ev-${ev.id}`}
                      onClick={() => onVerifyEvidence(ev.id)}
                      style={{ fontSize: '0.75rem', padding: '0.35rem 0.7rem' }}
                    >
                      <IconCheckCircle size={13} className="inline mr-1" /> Vérifier preuve
                    </Button>
                  )}
                </div>
              ))
            )}
            {snapshot.quarantine.slice(0, 3).map((q) => (
              <div
                key={q.id}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: 'var(--df-radius-sm)',
                  border: '1px dashed var(--df-status-warning)',
                  fontSize: '0.76rem',
                  color: 'var(--df-text-secondary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>
                  <IconAlertTriangle size={13} className="inline mr-1" />
                  <strong>QUARANTAINE [{q.provider}]</strong> Boîtier {q.externalDeviceId || 'inconnu'} : {q.quarantineReason}
                </span>
                <Badge variant="warning">{q.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* STAGE 03 : SIGNAUX & RULE MANIFEST */}
      {showSection('SIGNALS') && (
        <Card style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--df-text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <IconCpu size={16} /> Stage 03 — Exécutions de Règles (`signal_rule_executions`) &amp; Rule Manifest
            </h3>
            <Badge variant="ok">{snapshot.ruleManifest.activeCount} règles actives</Badge>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
            {snapshot.ruleExecutions.slice(0, 4).map((ex) => (
              <div
                key={ex.id}
                style={{
                  padding: '0.75rem',
                  borderRadius: 'var(--df-radius-sm)',
                  border: '1px solid var(--df-border-subtle)',
                  background: 'var(--df-bg-surface-2)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.82rem', color: 'var(--df-text-main)' }}>
                    {ex.ruleId} v{ex.ruleVersion}
                  </strong>
                  <Badge variant={ex.evaluationResult === 'SIGNAL_EMITTED' ? 'warning' : 'neutral'}>
                    {ex.evaluationResult}
                  </Badge>
                </div>
                <p style={{ fontSize: '0.74rem', color: 'var(--df-text-secondary)', margin: '0.35rem 0 0 0' }}>
                  {ex.explanationFr || ex.ruleFamily}
                </p>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {snapshot.ruleManifest.rules.slice(0, 10).map((r) => (
              <Badge key={r.id} variant={r.isLockedByLaw ? 'danger' : r.status === 'active' ? 'ok' : 'neutral'}>
                {r.isLockedByLaw ? '🔒 ' : ''}{r.id} ({r.status})
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {/* STAGE 04 & 05 : CORRELATIONS & CONTROL CASES */}
      {(showSection('CORRELATIONS') || showSection('CASES')) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
          {showSection('CORRELATIONS') && (
            <Card style={{ padding: '1.25rem' }}>
              <h3 style={{ margin: '0 0 0.85rem 0', fontSize: '1rem', fontWeight: 800, color: 'var(--df-text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <IconActivity size={16} /> Stage 04 — Corrélations Cross-Signaux
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {snapshot.correlations.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--df-text-muted)' }}>Aucune corrélation détectée.</div>
                ) : (
                  snapshot.correlations.slice(0, 5).map((c) => (
                    <div key={c.id} style={{ padding: '0.75rem', borderRadius: 'var(--df-radius-sm)', border: '1px solid var(--df-border-subtle)', background: 'var(--df-bg-surface-2)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                        <strong style={{ fontSize: '0.82rem', color: 'var(--df-text-main)' }}>
                          {c.correlationCode} • {c.componentDomain}
                        </strong>
                        <Badge variant={c.relationshipClassification === 'VERIFIED_CAUSALITY' ? 'ok' : 'warning'}>
                          {c.relationshipClassification} ({c.confidenceScore}%)
                        </Badge>
                      </div>
                      <p style={{ fontSize: '0.74rem', color: 'var(--df-text-secondary)', margin: '0.3rem 0' }}>{c.summaryFr}</p>
                      {c.relationshipClassification !== 'VERIFIED_CAUSALITY' && (
                        <Button
                          variant="secondary"
                          disabled={busyActionId === `corr-${c.id}`}
                          onClick={() => onVerifyCausality(c.id)}
                          style={{ fontSize: '0.72rem', padding: '0.3rem 0.65rem' }}
                        >
                          Confirmer causalité
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}

          {showSection('CASES') && (
            <Card style={{ padding: '1.25rem' }}>
              <h3 style={{ margin: '0 0 0.85rem 0', fontSize: '1rem', fontWeight: 800, color: 'var(--df-text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <IconShieldCheck size={16} /> Stage 05 — Cas de Contrôle &amp; SLA
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {snapshot.controlCases.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--df-text-muted)' }}>Aucun cas de contrôle actif.</div>
                ) : (
                  snapshot.controlCases.slice(0, 5).map((cc) => (
                    <div key={cc.id} style={{ padding: '0.75rem', borderRadius: 'var(--df-radius-sm)', border: '1px solid var(--df-border-subtle)', background: 'var(--df-bg-surface-2)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                        <strong style={{ fontSize: '0.82rem', color: 'var(--df-text-main)' }}>
                          {cc.caseCode} — {cc.titleFr}
                        </strong>
                        <Badge variant={cc.slaBreached ? 'danger' : cc.priority === 'CRITICAL' ? 'warning' : 'ok'}>
                          {cc.status}
                        </Badge>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--df-text-secondary)', marginTop: '0.25rem' }}>
                        Responsable : {cc.assignedToEmail || 'Non assigné'} • Escalade Niv. {cc.escalationLevel}
                      </div>
                      {cc.status === 'OPEN' && (
                        <Button
                          variant="secondary"
                          disabled={busyActionId === `case-${cc.id}`}
                          onClick={() => onTransitionCase(cc.id, 'TRIAGED')}
                          style={{ fontSize: '0.72rem', padding: '0.3rem 0.65rem', marginTop: '0.4rem' }}
                        >
                          Trier ce cas (TRIAGED)
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* STAGE 07 & 08 : ACTIONS/OUTBOX & OUTCOMES */}
      {(showSection('ACTIONS') || showSection('OUTCOMES')) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
          {showSection('ACTIONS') && (
            <Card style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--df-text-main)' }}>
                  Stage 07 — Actions &amp; Outbox Transactionnel
                </h3>
                <Button
                  variant="secondary"
                  disabled={busyActionId === 'outbox-process'}
                  onClick={onProcessOutbox}
                  style={{ fontSize: '0.72rem', padding: '0.3rem 0.65rem' }}
                >
                  Traiter Outbox ({snapshot.outboxHealth.pendingCount})
                </Button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {snapshot.actions.slice(0, 4).map((act) => (
                  <div key={act.id} style={{ padding: '0.65rem 0.75rem', borderRadius: 'var(--df-radius-sm)', border: '1px solid var(--df-border-subtle)', background: 'var(--df-bg-surface-2)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong style={{ fontSize: '0.8rem', color: 'var(--df-text-main)' }}>{act.actionCode} • {act.titleFr}</strong>
                      <Badge variant={act.status === 'VERIFIED' ? 'ok' : act.status === 'FAILED' ? 'danger' : 'warning'}>{act.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {showSection('OUTCOMES') && (
            <Card style={{ padding: '1.25rem' }}>
              <h3 style={{ margin: '0 0 0.85rem 0', fontSize: '1rem', fontWeight: 800, color: 'var(--df-text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <IconTrendingUp size={16} /> Stage 08 — Résultats Vérifiés vs Estimés
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {snapshot.outcomes.slice(0, 4).map((out) => (
                  <div key={out.id} style={{ padding: '0.7rem', borderRadius: 'var(--df-radius-sm)', border: '1px solid var(--df-border-subtle)', background: 'var(--df-bg-surface-2)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.8rem', color: 'var(--df-text-main)' }}>{out.outcomeCode} • {out.outcomeCategory}</strong>
                      <Badge variant={out.status === 'VERIFIED' ? 'ok' : out.status === 'REFUTED' ? 'danger' : 'warning'}>
                        {out.status}
                      </Badge>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--df-text-secondary)', marginTop: '0.25rem' }}>
                      Attendu : {out.expectedValue ?? '--'} {out.expectedUnit || ''} | Vérifié : {out.verifiedValue ?? '--'} {out.expectedUnit || ''}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* STAGE 09 : APPRENTISSAGE ORGANISATIONNEL (R18) */}
      {showSection('LEARNING') && (
        <Card style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--df-text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <IconLock size={16} /> Stage 09 — Apprentissage Organisationnel (R18) &amp; Évolution Gouvernée des Règles
            </h3>
            <Badge variant="ok">auto_apply_forbidden = TRUE (Validation humaine obligatoire)</Badge>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.85rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--df-text-muted)', marginBottom: '0.5rem' }}>
                REVUES POST-INTERVENTION ({snapshot.reviews.length})
              </div>
              {snapshot.reviews.slice(0, 4).map((rev) => (
                <div key={rev.id} style={{ padding: '0.75rem', borderRadius: 'var(--df-radius-sm)', border: '1px solid var(--df-border-subtle)', background: 'var(--df-bg-surface-2)', marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.8rem', color: 'var(--df-text-main)' }}>{rev.reviewCode} • {rev.componentDomain}</strong>
                    <Badge variant={rev.status === 'VALIDATED' ? 'ok' : 'warning'}>{rev.status}</Badge>
                  </div>
                  <p style={{ fontSize: '0.73rem', color: 'var(--df-text-secondary)', margin: '0.3rem 0' }}>{rev.lessonsLearnedFr}</p>
                  {rev.status === 'DRAFT' && (
                    <Button
                      variant="secondary"
                      disabled={busyActionId === `rev-${rev.id}`}
                      onClick={() => onValidateReview(rev.id)}
                      style={{ fontSize: '0.72rem', padding: '0.25rem 0.6rem' }}
                    >
                      Valider revue
                    </Button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--df-text-muted)', marginBottom: '0.5rem' }}>
                DEMANDES DE CALIBRATION DE RÈGLES ({snapshot.ruleChanges.length})
              </div>
              {snapshot.ruleChanges.slice(0, 4).map((rcr) => (
                <div key={rcr.id} style={{ padding: '0.75rem', borderRadius: 'var(--df-radius-sm)', border: '1px solid var(--df-border-subtle)', background: 'var(--df-bg-surface-2)', marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.8rem', color: 'var(--df-text-main)' }}>
                      {rcr.requestCode} • {rcr.ruleId} ({rcr.currentRuleVersion} &rarr; {rcr.proposedRuleVersion})
                    </strong>
                    <Badge variant={rcr.status === 'APPROVED' ? 'ok' : rcr.status === 'REJECTED' ? 'danger' : 'warning'}>
                      {rcr.status}
                    </Badge>
                  </div>
                  <p style={{ fontSize: '0.73rem', color: 'var(--df-text-secondary)', margin: '0.3rem 0' }}>{rcr.justificationFr}</p>
                  {rcr.status === 'PROPOSED' && (
                    <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.4rem' }}>
                      <Button
                        variant="primary"
                        disabled={busyActionId === `rcr-${rcr.id}`}
                        onClick={() => onDecideRuleChange(rcr.id, 'APPROVED')}
                        style={{ fontSize: '0.72rem', padding: '0.25rem 0.65rem' }}
                      >
                        Approuver (SoD)
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busyActionId === `rcr-${rcr.id}`}
                        onClick={() => onDecideRuleChange(rcr.id, 'REJECTED')}
                        style={{ fontSize: '0.72rem', padding: '0.25rem 0.65rem' }}
                      >
                        Rejeter
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
