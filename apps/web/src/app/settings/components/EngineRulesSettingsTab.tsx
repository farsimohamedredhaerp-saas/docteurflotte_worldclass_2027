'use client';

import React, { useState, useMemo } from 'react';
import { Button } from '../../../components/Button';
import { IconShieldCheck, IconLock, IconRefreshCw } from '../../../components/navigation/TechIcons';
import type { EngineRuleCategory, EngineRuleCode, EngineRuleConfigEntry } from '@docteurflotte/contracts';
import type { EditingRuleState } from '../types';

interface EngineRulesSettingsTabProps {
  rulesList: EngineRuleConfigEntry[];
  isUpdatingRule: boolean;
  onSaveRuleParam: (editingRule: EditingRuleState) => Promise<boolean>;
  onResetRuleParam: (ruleCode: EngineRuleCode, paramKey: string) => Promise<void>;
}

const RULE_CATEGORIES: ReadonlyArray<{ id: EngineRuleCategory | 'ALL'; label: string }> = [
  { id: 'ALL', label: 'Tous' },
  { id: 'FISCAL', label: '⚖️ Fiscalité & SCF' },
  { id: 'TELEMATICS_PHYSICS', label: '🛰️ Télématique & Physique' },
  { id: 'REGULATORY', label: '📜 Réglementaire & Sécurité' },
  { id: 'PROCUREMENT_WORKSHOP', label: '🔧 Achats & Atelier' },
];

export function EngineRulesSettingsTab({
  rulesList,
  isUpdatingRule,
  onSaveRuleParam,
  onResetRuleParam,
}: EngineRulesSettingsTabProps) {
  const [rulesCategory, setRulesCategory] = useState<EngineRuleCategory | 'ALL'>('ALL');
  const [editingRule, setEditingRule] = useState<EditingRuleState | null>(null);

  const filteredRules = useMemo(() => {
    return rulesList.filter((r) => rulesCategory === 'ALL' || r.ruleCategory === rulesCategory);
  }, [rulesList, rulesCategory]);

  const handleSave = async () => {
    if (!editingRule) return;
    const ok = await onSaveRuleParam(editingRule);
    if (ok) setEditingRule(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ padding: '16px 20px', borderRadius: '12px', backgroundColor: 'var(--df-bg-surface-elevated)', border: '1px solid var(--df-border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
          <IconShieldCheck size={18} className="text-emerald-500" />
          <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--df-text-main)' }}>
            Matrice Dynamique des Règles de Contrôle Déterministes (14 Règles)
          </h3>
        </div>
        <p style={{ fontSize: '13px', color: 'var(--df-text-muted)', margin: 0 }}>
          Aucune constante n&apos;est codée en dur. Les seuils légaux DGI sont verrouillés par la loi, tandis que les paramètres d&apos;exploitation (ralenti, tolérance d&apos;arrondi, températures) sont ajustables pour votre organisation.
        </p>
      </div>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {RULE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setRulesCategory(cat.id)}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 600,
              border: '1px solid var(--df-border-subtle)',
              backgroundColor: rulesCategory === cat.id ? 'var(--df-brand-primary)' : 'var(--df-bg-surface)',
              color: rulesCategory === cat.id ? '#ffffff' : 'var(--df-text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--df-border-subtle)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
          <thead>
            <tr style={{ backgroundColor: 'var(--df-bg-surface-elevated)', borderBottom: '1px solid var(--df-border-subtle)', color: 'var(--df-text-muted)' }}>
              <th style={{ padding: '10px 14px' }}>Règle</th>
              <th style={{ padding: '10px 14px' }}>Paramètre</th>
              <th style={{ padding: '10px 14px' }}>Description &amp; Cadre Légal</th>
              <th style={{ padding: '10px 14px' }}>Valeur Active</th>
              <th style={{ padding: '10px 14px', textAlign: 'center' }}>Statut Légal</th>
              <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredRules.map((rule) => {
              const isEditingThis = editingRule?.code === rule.ruleCode && editingRule?.key === rule.paramKey;
              return (
                <tr key={`${rule.ruleCode}-${rule.paramKey}`} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                  <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--df-brand-primary)', fontSize: '11px' }}>
                    {rule.ruleCode}
                  </td>
                  <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '12px', color: 'var(--df-text-main)' }}>
                    {rule.paramKey}
                  </td>
                  <td style={{ padding: '12px 14px', color: 'var(--df-text-muted)', fontSize: '12px', maxWidth: '300px' }}>
                    {rule.description || '—'}
                  </td>
                  <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 600, color: 'var(--df-text-main)' }}>
                    {isEditingThis ? (
                      <input
                        type="text"
                        value={editingRule.value}
                        onChange={(e) => setEditingRule({ ...editingRule, value: e.target.value })}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--df-bg-surface)',
                          border: '1px solid var(--df-brand-primary)',
                          color: 'var(--df-text-main)',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                          width: '120px',
                        }}
                      />
                    ) : (
                      <span>{typeof rule.paramValue === 'object' ? JSON.stringify(rule.paramValue) : String(rule.paramValue)}</span>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                    {rule.isLockedByLaw ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700, backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                        <IconLock size={12} /> Ordre Public DGI
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700, backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                        ✓ Personnalisable
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                    {rule.isLockedByLaw ? (
                      <span style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Non modifiable</span>
                    ) : isEditingThis ? (
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        <Button type="button" size="sm" variant="primary" isLoading={isUpdatingRule} onClick={handleSave}>
                          Enregistrer
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setEditingRule(null)}>
                          Annuler
                        </Button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setEditingRule({
                              code: rule.ruleCode,
                              key: rule.paramKey,
                              value: typeof rule.paramValue === 'object' ? JSON.stringify(rule.paramValue) : String(rule.paramValue),
                              category: rule.ruleCategory,
                            })
                          }
                        >
                          Modifier
                        </Button>
                        {rule.tenantId && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => onResetRuleParam(rule.ruleCode, rule.paramKey)}
                            title="Rétablir la valeur du pack national Algérie"
                          >
                            <IconRefreshCw size={12} />
                          </Button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {filteredRules.length === 0 && (
              <tr>
                <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: 'var(--df-text-muted)' }}>
                  Chargement des paramètres déterministes...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

