'use client';

import React from 'react';
import Link from 'next/link';
import { IconShieldCheck } from '../../../components/navigation/TechIcons';
import { settingsInputStyle, settingsHelperStyle, type TenantSettingsFormState } from '../types';

interface OperationalSettingsTabProps {
  formState: TenantSettingsFormState;
  onUpdateField: <K extends keyof TenantSettingsFormState>(
    key: K,
    value: TenantSettingsFormState[K]
  ) => void;
}

export function OperationalSettingsTab({ formState, onUpdateField }: OperationalSettingsTabProps) {
  return (
    <div>
      <div
        style={{
          padding: '16px 20px',
          borderRadius: '12px',
          backgroundColor: 'rgba(0, 210, 255, 0.06)',
          border: '1px solid rgba(0, 210, 255, 0.25)',
          marginBottom: '28px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '14px',
        }}
      >
        <IconShieldCheck size={22} className="text-cyan-400 mt-0.5" />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--df-accent-cyan)', marginBottom: '4px' }}>
            Périodicités &amp; Tolérances d&apos;Entretien : Modèle OEM-First par Actif
          </div>
          <div style={{ fontSize: '13px', color: 'var(--df-text-muted)', lineHeight: 1.5 }}>
            Conformément aux règles de l&apos;art mécanique et à la doctrine DocteurFlotte, les intervalles de révision (vidange moteur, courroies, filtres, cycles d&apos;heures) et leurs marges de déclenchement ne sont <strong>pas uniformes pour toute l&apos;entreprise</strong>. Ils sont gouvernés au niveau de chaque véhicule selon sa <strong>Marque, son Modèle, sa Motorisation et son Année</strong> dans le carnet constructeur OEM.
          </div>
          <div style={{ marginTop: '10px' }}>
            <Link
              href="/assets"
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--df-accent-cyan)',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>Gérer et personnaliser les plans d&apos;entretien constructeur dans le Parc d&apos;Actifs</span>
              <span>→</span>
            </Link>
          </div>
        </div>
      </div>

      <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '6px' }}>
        Contrôle Métrologique &amp; Intégrité des Données de Compteurs
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--df-text-muted)', marginBottom: '24px' }}>
        Configurez les tolérances globales de détection d&apos;anomalies de saisie ou de télémétrie (recul de compteur, dépassement journalier suspect) et les préavis des contrôles réglementaires d&apos;État.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
        <div>
          <label htmlFor="noticeDaysInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Préavis Contrôles Réglementaires Légaux (Jours)
          </label>
          <input
            id="noticeDaysInput"
            type="number"
            min={1}
            value={formState.noticeDays}
            onChange={(e) => onUpdateField('noticeDays', Number(e.target.value))}
            style={settingsInputStyle}
          />
          <span style={settingsHelperStyle}>Anticipation obligatoire : visite technique ENACTA, épreuves citernes, extincteurs.</span>
        </div>

        <div>
          <label htmlFor="rollbackInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Tolérance Recul Compteur ({formState.measurementSystem === 'METRIC' ? 'km' : 'mi'})
          </label>
          <input
            id="rollbackInput"
            type="number"
            min={0}
            value={formState.rollbackToleranceKm}
            onChange={(e) => onUpdateField('rollbackToleranceKm', Number(e.target.value))}
            style={settingsInputStyle}
          />
          <span style={settingsHelperStyle}>0 = Alerte anti-fraude et mise en quarantaine immédiate dès qu&apos;un compteur régresse.</span>
        </div>

        <div>
          <label htmlFor="dailyKmInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Plafond Journalier Anormal ({formState.measurementSystem === 'METRIC' ? 'km/j' : 'mi/j'})
          </label>
          <input
            id="dailyKmInput"
            type="number"
            min={100}
            value={formState.dailyKmExcessThreshold}
            onChange={(e) => onUpdateField('dailyKmExcessThreshold', Number(e.target.value))}
            style={settingsInputStyle}
          />
          <span style={settingsHelperStyle}>Alerte sur anomalie de saisie manuelle ou parcours télématique aberrant.</span>
        </div>
      </div>
    </div>
  );
}

