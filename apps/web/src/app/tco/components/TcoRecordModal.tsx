'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '../../../components/Button';
import { IconX } from '../../../components/navigation/TechIcons';
import type { AssetTcoRecord } from '../types';

interface TcoRecordModalProps {
  isOpen: boolean;
  editingRecord: AssetTcoRecord | null;
  onClose: () => void;
  onSave: (formState: Partial<AssetTcoRecord>, editingRecord: AssetTcoRecord | null) => boolean;
}

const DEFAULT_FORM: Partial<AssetTcoRecord> = {
  registrationNumber: '',
  makeModel: '',
  category: 'PL_BENNE',
  categoryLabel: 'PL Benne Chantier',
  kmOrHoursPeriod: 5000,
  unitType: 'km',
  fuelCostDzd: 180000,
  maintenanceCostDzd: 60000,
  driverCostDzd: 90000,
  tiresAndOtherDzd: 30000,
  targetBudgetPerUnitDzd: 75.0,
};

export function TcoRecordModal({
  isOpen,
  editingRecord,
  onClose,
  onSave,
}: TcoRecordModalProps) {
  const [formState, setFormState] = useState<Partial<AssetTcoRecord>>(DEFAULT_FORM);

  useEffect(() => {
    if (isOpen) {
      setFormState(editingRecord ? { ...editingRecord } : DEFAULT_FORM);
    }
  }, [isOpen, editingRecord]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSave(formState, editingRecord)) {
      onClose();
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: '1rem',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '540px',
          background: 'var(--df-bg-surface-1)',
          border: '1px solid var(--df-border-subtle)',
          borderRadius: 'var(--df-radius-lg)',
          boxShadow: 'var(--df-shadow-lg)',
          padding: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--df-text-main)' }}>
            {editingRecord ? 'Modifier Fiche Coût TCO' : 'Nouvelle Fiche de Coût TCO'}
          </h3>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--df-text-muted)', cursor: 'pointer' }} aria-label="Fermer">
            <IconX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Immatriculation *
              </label>
              <input
                type="text"
                required
                placeholder="00421-116-16"
                value={formState.registrationNumber || ''}
                onChange={(e) => setFormState({ ...formState, registrationNumber: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                  fontFamily: 'var(--df-font-mono)',
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Modèle Véhicule
              </label>
              <input
                type="text"
                placeholder="Renault Trucks K 480"
                value={formState.makeModel || ''}
                onChange={(e) => setFormState({ ...formState, makeModel: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Usage Période (Distance ou Heures) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={formState.kmOrHoursPeriod || ''}
                onChange={(e) => setFormState({ ...formState, kmOrHoursPeriod: Number(e.target.value) })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                  fontFamily: 'var(--df-font-mono)',
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Unité
              </label>
              <select
                value={formState.unitType || 'km'}
                onChange={(e) => setFormState({ ...formState, unitType: e.target.value as AssetTcoRecord['unitType'] })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                }}
              >
                <option value="km">Kilomètres (km)</option>
                <option value="h">Heures Moteur (h)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Carburant Gasoil (DA)
              </label>
              <input
                type="number"
                value={formState.fuelCostDzd || 0}
                onChange={(e) => setFormState({ ...formState, fuelCostDzd: Number(e.target.value) })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                  fontFamily: 'var(--df-font-mono)',
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Maintenance &amp; Pièces (DA)
              </label>
              <input
                type="number"
                value={formState.maintenanceCostDzd || 0}
                onChange={(e) => setFormState({ ...formState, maintenanceCostDzd: Number(e.target.value) })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                  fontFamily: 'var(--df-font-mono)',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Chauffeur &amp; Missions (DA)
              </label>
              <input
                type="number"
                value={formState.driverCostDzd || 0}
                onChange={(e) => setFormState({ ...formState, driverCostDzd: Number(e.target.value) })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                  fontFamily: 'var(--df-font-mono)',
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--df-text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                Budget Cible par Unité (DA/{formState.unitType})
              </label>
              <input
                type="number"
                step="0.1"
                value={formState.targetBudgetPerUnitDzd || 0}
                onChange={(e) => setFormState({ ...formState, targetBudgetPerUnitDzd: Number(e.target.value) })}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  background: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  borderRadius: 'var(--df-radius-sm)',
                  color: 'var(--df-text-main)',
                  fontFamily: 'var(--df-font-mono)',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '1rem' }}>
            <Button variant="secondary" size="sm" type="button" onClick={onClose}>
              Annuler
            </Button>
            <Button variant="primary" size="sm" type="submit">
              {editingRecord ? 'Enregistrer Modifications' : 'Créer la Fiche TCO'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

