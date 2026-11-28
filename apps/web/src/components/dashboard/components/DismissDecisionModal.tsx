'use client';

import React, { useState, useEffect } from 'react';
import { Modal } from '../../ui/Modal';
import { Button } from '../../Button';
import { Badge } from '../../Badge';
import { IconAlertTriangle } from '../../navigation/TechIcons';
import type { DecisionItem } from '../types';

interface DismissDecisionModalProps {
  isOpen: boolean;
  decision: DecisionItem | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

const PRESET_REASONS = [
  'Mission critique prioritaire en cours avec accord direction d’exploitation',
  'Intervention ou révision atelier déjà planifiée sous 48h',
  'Actif en attente de pièces détachées au magasin PDR',
  'Actif temporairement consigné sur chantier',
] as const;

export function DismissDecisionModal({
  isOpen,
  decision,
  onClose,
  onConfirm,
}: DismissDecisionModalProps) {
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!decision) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || isSubmitting) return;
    setIsSubmitting(true);
    onConfirm(reason.trim());
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={
        <div className="flex items-center gap-2">
          <span className="text-amber-500">
            <IconAlertTriangle size={18} />
          </span>
          <span>Différer l&apos;Arbitrage Décisionnel</span>
        </div>
      }
      subtitle="Conformité Piste d'Audit &amp; Loi 18-07 ANPDP"
      footer={
        <div className="flex justify-end gap-2 w-full">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Annuler
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSubmit}
            disabled={!reason.trim() || isSubmitting}
          >
            {isSubmitting ? 'Enregistrement...' : 'Confirmer le report'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 rounded-lg border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-2)] text-xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <strong className="font-semibold text-[var(--df-text-main)]">
              {decision.assetName} ({decision.assetId})
            </strong>
            <Badge variant="warning">{decision.urgency.toUpperCase()}</Badge>
          </div>
          <p className="text-[var(--df-text-secondary)] line-clamp-2">
            {decision.anomalyTitle}
          </p>
          <div className="mt-2 text-[11px] text-[var(--df-text-muted)] font-mono">
            Risque estimé en cas d&apos;inaction :{' '}
            <span className="text-[var(--df-status-danger-text)] font-semibold">
              {decision.costInactionEstimate || decision.costEstimate}
            </span>
          </div>
        </div>

        <div>
          <label
            htmlFor="dismiss-reason-select"
            className="block text-xs font-semibold text-[var(--df-text-main)] mb-1"
          >
            Motifs standards d&apos;exploitation
          </label>
          <select
            id="dismiss-reason-select"
            className="w-full text-xs p-2 rounded-md border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] text-[var(--df-text-main)] outline-none focus:border-[var(--df-accent-blue)]"
            onChange={(e) => {
              if (e.target.value) setReason(e.target.value);
            }}
            defaultValue=""
          >
            <option value="" disabled>
              Sélectionner un motif prédéfini...
            </option>
            {PRESET_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="dismiss-reason-text"
            className="block text-xs font-semibold text-[var(--df-text-main)] mb-1"
          >
            Justification opérationnelle obligatoire (Loi 18-07) *
          </label>
          <textarea
            id="dismiss-reason-text"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Précisez les circonstances d'exploitation ayant motivé le report de cette intervention..."
            required
            className="w-full text-xs p-2.5 rounded-md border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] text-[var(--df-text-main)] outline-none focus:border-[var(--df-accent-blue)] placeholder:text-[var(--df-text-muted)] resize-none"
          />
          <span className="text-[10px] text-[var(--df-text-muted)] block mt-1">
            Ce motif est horodaté et consigné de manière immuable dans le registre d&apos;arbitrage du tenant.
          </span>
        </div>
      </form>
    </Modal>
  );
}
