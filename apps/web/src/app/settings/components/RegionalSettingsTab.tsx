'use client';

import React from 'react';
import { settingsInputStyle, type TenantSettingsFormState } from '../types';

interface RegionalSettingsTabProps {
  formState: TenantSettingsFormState;
  onUpdateField: <K extends keyof TenantSettingsFormState>(
    key: K,
    value: TenantSettingsFormState[K]
  ) => void;
}

export function RegionalSettingsTab({ formState, onUpdateField }: RegionalSettingsTabProps) {
  return (
    <div>
      <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '6px' }}>
        Identité, Devise &amp; Formats Locaux
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--df-text-muted)', marginBottom: '24px' }}>
        Paramétrez les conventions d&apos;affichage adaptées à votre implantation géographique.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
        <div>
          <label htmlFor="currencySelect" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Devise Principale de Comptabilité
          </label>
          <select
            id="currencySelect"
            value={formState.currency}
            onChange={(e) => onUpdateField('currency', e.target.value)}
            style={settingsInputStyle}
          >
            <option value="DZD">Dinar Algérien (DZD — د.ج)</option>
            <option value="EUR">Euro (EUR — €)</option>
            <option value="USD">Dollar Américain (USD — $)</option>
            <option value="TND">Dinar Tunisien (TND)</option>
            <option value="MAD">Dirham Marocain (MAD)</option>
          </select>
        </div>

        <div>
          <label htmlFor="systemSelect" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Système de Mesure des Actifs
          </label>
          <select
            id="systemSelect"
            value={formState.measurementSystem}
            onChange={(e) => onUpdateField('measurementSystem', e.target.value as 'METRIC' | 'IMPERIAL')}
            style={settingsInputStyle}
          >
            <option value="METRIC">Métrique (km, Litres, tonnes)</option>
            <option value="IMPERIAL">Impérial (miles, gallons, US tons)</option>
          </select>
        </div>

        <div>
          <label htmlFor="tzSelect" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Fuseau Horaire de l&apos;Organisation
          </label>
          <select
            id="tzSelect"
            value={formState.timezone}
            onChange={(e) => onUpdateField('timezone', e.target.value)}
            style={settingsInputStyle}
          >
            <option value="Africa/Algiers">Afrique / Alger (UTC+1)</option>
            <option value="Europe/Paris">Europe / Paris (UTC+1 / UTC+2)</option>
            <option value="UTC">UTC (Temps Universel)</option>
          </select>
        </div>

        <div>
          <label htmlFor="dateFormatSelect" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Format d&apos;Affichage des Dates
          </label>
          <select
            id="dateFormatSelect"
            value={formState.dateFormat}
            onChange={(e) => onUpdateField('dateFormat', e.target.value)}
            style={settingsInputStyle}
          >
            <option value="DD/MM/YYYY">JJ/MM/AAAA (ex: 24/10/2026)</option>
            <option value="YYYY-MM-DD">AAAA-MM-JJ (Norme ISO)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

