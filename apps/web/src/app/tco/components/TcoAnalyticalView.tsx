'use client';

import React from 'react';
import { Card } from '../../../components/Card';
import { Button } from '../../../components/Button';
import { VehicleSilhouette } from '../../../components/ui/VehicleSilhouette';
import { IconBarChart3, IconEdit, IconTrash } from '../../../components/navigation/TechIcons';
import type { AssetTcoRecord } from '../types';

interface TcoAnalyticalViewProps {
  totalRecordsCount: number;
  filteredData: AssetTcoRecord[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  onOpenAdd: () => void;
  onOpenEdit: (rec: AssetTcoRecord) => void;
  onDelete: (id: string, plate: string) => void;
}

const CATEGORIES = [
  { id: 'ALL', label: 'Tous' },
  { id: 'PL', label: 'Poids Lourds' },
  { id: 'ENGIN', label: 'Engins BTP' },
  { id: 'VUL', label: 'Utilitaires' },
] as const;

export function TcoAnalyticalView({
  totalRecordsCount,
  filteredData,
  selectedCategory,
  onSelectCategory,
  onOpenAdd,
  onOpenEdit,
  onDelete,
}: TcoAnalyticalViewProps) {
  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <Card>
          <span style={{ fontSize: '0.72rem', color: 'var(--df-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>TCO Moyen Poids Lourds</span>
          <div className="df-mono" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--df-text-main)', margin: '0.25rem 0' }}>76.20 DA / km</div>
          <span style={{ fontSize: '0.70rem', color: 'var(--df-status-ok)' }}>-3.5% vs budget</span>
        </Card>

        <Card>
          <span style={{ fontSize: '0.72rem', color: 'var(--df-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Coût Horaire BTP</span>
          <div className="df-mono" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--df-text-main)', margin: '0.25rem 0' }}>3 406 DA / h</div>
          <span style={{ fontSize: '0.70rem', color: 'var(--df-text-muted)' }}>Par heure de godet</span>
        </Card>

        <Card>
          <span style={{ fontSize: '0.72rem', color: 'var(--df-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Économie Nette Réalisée</span>
          <div className="df-mono" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--df-status-ok)', margin: '0.25rem 0' }}>+380 000 DA</div>
          <span style={{ fontSize: '0.70rem', color: 'var(--df-status-ok)' }}>Ce mois vs prévisionnel</span>
        </Card>
      </div>

      <div
        style={{
          background: 'var(--df-bg-surface-1)',
          border: '1px solid var(--df-border-subtle)',
          borderRadius: 'var(--df-radius-lg)',
          overflow: 'hidden',
          boxShadow: 'var(--df-shadow-sm)',
        }}
      >
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--df-border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--df-text-main)' }}>
            Grand Livre Analytique des Véhicules ({filteredData.length})
          </div>

          <div style={{ display: 'flex', gap: '0.35rem' }}>
            {CATEGORIES.map((f) => (
              <button
                key={f.id}
                onClick={() => onSelectCategory(f.id)}
                style={{
                  background: selectedCategory === f.id ? 'var(--df-accent-blue)' : 'var(--df-bg-surface-2)',
                  color: selectedCategory === f.id ? '#FFFFFF' : 'var(--df-text-secondary)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  padding: '0.35rem 0.75rem',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--df-bg-surface-2)', borderBottom: '1px solid var(--df-border-subtle)', color: 'var(--df-text-secondary)', textTransform: 'uppercase', fontSize: '0.70rem' }}>
                <th style={{ padding: '0.75rem 1rem' }}>Immatriculation</th>
                <th style={{ padding: '0.75rem 1rem' }}>Usage Période</th>
                <th style={{ padding: '0.75rem 1rem' }}>Carburant Naftal</th>
                <th style={{ padding: '0.75rem 1rem' }}>Maintenance</th>
                <th style={{ padding: '0.75rem 1rem' }}>Total DZD</th>
                <th style={{ padding: '0.75rem 1rem' }}>Coût / km ou h</th>
                <th style={{ padding: '0.75rem 1rem' }}>Budget Cible</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions CRUD</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '3rem 1rem', textAlign: 'center' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#60a5fa', marginBottom: '0.75rem' }}>
                      <IconBarChart3 size={20} />
                    </div>
                    <div style={{ fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '0.25rem' }}>
                      {totalRecordsCount === 0 ? 'Aucune fiche TCO enregistrée' : 'Aucun actif ne correspond à ce filtre'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--df-text-muted)', marginBottom: '1rem' }}>
                      {totalRecordsCount === 0
                        ? 'Créez une première entrée analytique ou activez le mode démo pour visualiser les coûts complets.'
                        : 'Sélectionnez une autre catégorie.'}
                    </div>
                    {totalRecordsCount === 0 && (
                      <Button variant="primary" size="sm" onClick={onOpenAdd}>
                        + Nouvelle Fiche TCO
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredData.map((row) => (
                  <tr key={row.id} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div
                          style={{
                            width: '48px',
                            height: '28px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'var(--df-bg-surface-2)',
                            borderRadius: 'var(--df-radius-sm)',
                            border: '1px solid var(--df-border-subtle)',
                            flexShrink: 0,
                          }}
                        >
                          <VehicleSilhouette
                            brand={row.makeModel}
                            category={row.category}
                            size="sm"
                            color="var(--df-text-secondary)"
                          />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--df-text-main)', fontFamily: 'var(--df-font-mono)' }}>
                            {row.registrationNumber}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--df-text-muted)' }}>{row.makeModel}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--df-font-mono)' }}>
                      {row.kmOrHoursPeriod.toLocaleString('fr-DZ')} {row.unitType}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--df-font-mono)' }}>
                      {row.fuelCostDzd.toLocaleString('fr-DZ')} DA
                    </td>
                    <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--df-font-mono)' }}>
                      {row.maintenanceCostDzd.toLocaleString('fr-DZ')} DA
                    </td>
                    <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--df-font-mono)', fontWeight: 700 }}>
                      {row.totalCostDzd.toLocaleString('fr-DZ')} DA
                    </td>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <div className="df-mono" style={{ fontWeight: 800, color: row.status === 'OVER_BUDGET' ? 'var(--df-status-danger)' : 'var(--df-status-ok)' }}>
                        {row.costPerUnitDzd.toFixed(1)} DA/{row.unitType}
                      </div>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', fontFamily: 'var(--df-font-mono)', color: 'var(--df-text-muted)' }}>
                      {row.targetBudgetPerUnitDzd.toFixed(1)} DA/{row.unitType}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          onClick={() => onOpenEdit(row)}
                          title="Modifier cette fiche"
                          style={{
                            background: 'var(--df-bg-surface-2)',
                            border: '1px solid var(--df-border-subtle)',
                            borderRadius: 'var(--df-radius-sm)',
                            padding: '0.35rem 0.55rem',
                            color: 'var(--df-text-secondary)',
                            cursor: 'pointer',
                          }}
                        >
                          <IconEdit size={13} />
                        </button>
                        <button
                          onClick={() => onDelete(row.id, row.registrationNumber)}
                          title="Supprimer cette fiche"
                          style={{
                            background: 'var(--df-status-danger-bg)',
                            border: '1px solid var(--df-status-danger-border)',
                            borderRadius: 'var(--df-radius-sm)',
                            padding: '0.35rem 0.55rem',
                            color: 'var(--df-status-danger-text)',
                            cursor: 'pointer',
                          }}
                        >
                          <IconTrash size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

