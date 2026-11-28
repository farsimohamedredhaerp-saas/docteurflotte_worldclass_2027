'use client';

import React from 'react';
import { Button } from '../../../components/Button';
import {
  IconBarChart3,
  IconCheck,
  IconShieldCheck,
  IconAlertTriangle,
  IconPlus,
} from '../../../components/navigation/TechIcons';
import type { TcoStatusFilter } from '../types';

interface TcoSidebarProps {
  statusFilter: TcoStatusFilter;
  onSelectStatus: (status: TcoStatusFilter) => void;
  counts: { total: number; optimal: number; onTrack: number; overBudget: number };
  onOpenAdd: () => void;
}

export function TcoSidebar({
  statusFilter,
  onSelectStatus,
  counts,
  onOpenAdd,
}: TcoSidebarProps) {
  const navItems: ReadonlyArray<{
    id: TcoStatusFilter;
    label: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    { id: 'ALL', label: 'Toutes les Fiches', count: counts.total, icon: <IconBarChart3 size={14} /> },
    { id: 'OPTIMAL', label: 'Sous Budget (Gain)', count: counts.optimal, icon: <IconCheck size={14} className="text-emerald-500" /> },
    { id: 'ON_TRACK', label: 'En Cible Budgétaire', count: counts.onTrack, icon: <IconShieldCheck size={14} className="text-blue-500" /> },
    { id: 'OVER_BUDGET', label: 'En Dérive de Coût', count: counts.overBudget, icon: <IconAlertTriangle size={14} className="text-rose-500" /> },
  ];

  return (
    <aside
      style={{
        width: '260px',
        flexShrink: 0,
        background: 'var(--df-bg-surface-1)',
        border: '1px solid var(--df-border-subtle)',
        borderRadius: 'var(--df-radius-lg)',
        padding: '1rem',
        boxShadow: 'var(--df-shadow-sm)',
        position: 'sticky',
        top: '90px',
      }}
    >
      <div style={{ fontSize: '0.70rem', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
        Filtres Contrôle de Gestion
      </div>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onSelectStatus(item.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.60rem 0.75rem',
              borderRadius: 'var(--df-radius-md)',
              border: statusFilter === item.id ? '1px solid var(--df-accent-blue)' : '1px solid transparent',
              background: statusFilter === item.id ? 'var(--df-accent-blue-subtle)' : 'transparent',
              color: statusFilter === item.id ? 'var(--df-accent-blue)' : 'var(--df-text-secondary)',
              fontWeight: statusFilter === item.id ? 700 : 500,
              fontSize: '0.80rem',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all var(--df-transition-fast)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </span>
            <span
              className="df-mono"
              style={{
                fontSize: '0.68rem',
                padding: '1px 5px',
                borderRadius: '4px',
                background: statusFilter === item.id ? 'var(--df-accent-blue)' : 'var(--df-bg-surface-2)',
                color: statusFilter === item.id ? '#FFFFFF' : 'var(--df-text-muted)',
              }}
            >
              {item.count}
            </span>
          </button>
        ))}
      </nav>

      <div style={{ height: '1px', background: 'var(--df-border-subtle)', margin: '1rem 0' }} />

      <Button variant="primary" size="sm" onClick={onOpenAdd} style={{ width: '100%', justifyContent: 'center' }}>
        <IconPlus size={14} />
        <span>+ Fiche Coût TCO</span>
      </Button>

      <div style={{ marginTop: '1.25rem', padding: '0.65rem', background: 'var(--df-bg-surface-2)', borderRadius: 'var(--df-radius-md)', fontSize: '0.70rem', color: 'var(--df-text-muted)' }}>
        <div style={{ fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '0.2rem' }}>
          Devise &amp; Métrologie DZ
        </div>
        Tous les montants sont calculés en Dinars Algériens (DZD) selon le barème officiel Naftal.
      </div>
    </aside>
  );
}

