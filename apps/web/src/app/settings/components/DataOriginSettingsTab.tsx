'use client';

import React, { useState } from 'react';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';

interface DataOriginSettingsTabProps {
  dataOrigin: string;
  isPurging: boolean;
  onConfirmPurge: () => void;
}

export function DataOriginSettingsTab({
  dataOrigin,
  isPurging,
  onConfirmPurge,
}: DataOriginSettingsTabProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div>
      <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '6px' }}>
        Gestion des Données &amp; Séparation Démo
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--df-text-muted)', marginBottom: '24px' }}>
        Conformément aux interdictions absolues de l&apos;AGENTS.md, les données de démonstration ne sont jamais mélangées avec vos métriques de production.
      </p>

      <div style={{ padding: '20px', borderRadius: '12px', backgroundColor: 'var(--df-bg-surface-2)', border: '1px solid var(--df-border-subtle)', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--df-text-main)' }}>
            Origine des Données Actuelles :
          </span>
          <Badge variant={dataOrigin === 'DEMO' ? 'demo' : 'ok'}>
            {dataOrigin === 'DEMO' ? 'DONNÉES SYNTHÉTIQUES DÉMO' : 'DONNÉES RÉELLES UTILISATEUR'}
          </Badge>
        </div>
        <p style={{ fontSize: '13px', color: 'var(--df-text-muted)', margin: 0 }}>
          {dataOrigin === 'DEMO'
            ? 'Votre organisation exploite actuellement un jeu d’actifs de démonstration pour tester les scénarios décisionnels. Vous pouvez purger ces données pour amorcer l’import de votre flotte réelle.'
            : 'Votre organisation est configurée en mode réel. Aucune donnée synthétique n’est injectée.'}
        </p>
      </div>

      {dataOrigin === 'DEMO' && (
        <div>
          <Button
            type="button"
            variant="danger"
            size="md"
            isLoading={isPurging}
            onClick={() => setConfirmOpen(true)}
          >
            {isPurging ? 'Purge en cours...' : 'Purger les Données Démo & Basculer en Mode Réel'}
          </Button>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onConfirmPurge();
        }}
        title="Purger les données de démonstration"
        description="Attention : Cette action va marquer votre espace comme données réelles (USER_ENTRY). Confirmer la purge ?"
        confirmLabel="Confirmer la purge"
        cancelLabel="Annuler"
        variant="danger"
      />
    </div>
  );
}

