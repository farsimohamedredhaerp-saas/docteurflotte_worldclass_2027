'use client';

import React from 'react';
import { settingsInputStyle, settingsHelperStyle, type TenantSettingsFormState } from '../types';

interface EconomicSettingsTabProps {
  formState: TenantSettingsFormState;
  onUpdateField: <K extends keyof TenantSettingsFormState>(
    key: K,
    value: TenantSettingsFormState[K]
  ) => void;
}

export function EconomicSettingsTab({ formState, onUpdateField }: EconomicSettingsTabProps) {
  const { currency } = formState;

  return (
    <div>
      <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '6px' }}>
        Barèmes Financiers &amp; Moteur de Contrôle de Gestion
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--df-text-muted)', marginBottom: '24px' }}>
        Définissez vos coûts unitaires réels pour alimenter le calcul du TCO et du coût de l&apos;inaction.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
        <div>
          <label htmlFor="hourlyRateInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Taux Horaire Main-d&apos;œuvre Atelier ({currency} / heure)
          </label>
          <input
            id="hourlyRateInput"
            type="number"
            min={0}
            step={50}
            value={formState.hourlyLaborRate}
            onChange={(e) => onUpdateField('hourlyLaborRate', Number(e.target.value))}
            style={settingsInputStyle}
          />
          <span style={settingsHelperStyle}>Coût horaire standard imputé aux ordres de travail internes.</span>
        </div>

        <div>
          <label htmlFor="approvalThresholdInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Seuil d&apos;Approbation Direction ({currency})
          </label>
          <input
            id="approvalThresholdInput"
            type="number"
            min={1000}
            step={1000}
            value={formState.approvalExpenseThreshold}
            onChange={(e) => onUpdateField('approvalExpenseThreshold', Number(e.target.value))}
            style={settingsInputStyle}
          />
          <span style={settingsHelperStyle}>Toute dépense supérieure requiert validation managériale.</span>
        </div>

        <div>
          <label htmlFor="inactionMultiplierInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Multiplicateur Risque Coût Inaction (Ratio)
          </label>
          <input
            id="inactionMultiplierInput"
            type="number"
            min={1.0}
            max={10.0}
            step={0.1}
            value={formState.inactionRiskMultiplier}
            onChange={(e) => onUpdateField('inactionRiskMultiplier', Number(e.target.value))}
            style={settingsInputStyle}
          />
          <span style={settingsHelperStyle}>Ex: 3.5 = Réparer plus tard coûte en moyenne 3.5x plus cher.</span>
        </div>

        <div>
          <label htmlFor="fuelPriceInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
            Prix de Référence Carburant ({currency} / Litre)
          </label>
          <input
            id="fuelPriceInput"
            type="number"
            min={1}
            step={0.5}
            value={formState.referenceFuelPricePerLiter}
            onChange={(e) => onUpdateField('referenceFuelPricePerLiter', Number(e.target.value))}
            style={settingsInputStyle}
          />
          <span style={settingsHelperStyle}>Base de calcul pour les surconsommations et budgets prévisionnels.</span>
        </div>
      </div>

      <div style={{ marginTop: '28px', paddingTop: '24px', borderTop: '1px solid var(--df-border-subtle)' }}>
        <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '6px' }}>
          Assistance Routière, Remorquage &amp; Immobilisation Saharienne
        </h4>
        <p style={{ fontSize: '13px', color: 'var(--df-text-muted)', marginBottom: '20px' }}>
          Configurez vos forfaits de dépannage pour la Zone Tell/Nord et les Wilayas Sahariennes (SAD ➔ ADS, arbitrage financier DZD).
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          <div>
            <label htmlFor="towingBaseRateInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
              Forfait Remorquage Base — Zone Tell / Nord ({currency})
            </label>
            <input
              id="towingBaseRateInput"
              type="number"
              min={0}
              step={1000}
              value={formState.towingBaseRateTellDzd}
              onChange={(e) => onUpdateField('towingBaseRateTellDzd', Number(e.target.value))}
              style={settingsInputStyle}
            />
            <span style={settingsHelperStyle}>Tarif standard pour remorquage atelier en zone côtière et plaines.</span>
          </div>

          <div>
            <label htmlFor="towingSaharaInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
              Surcoût / Forfait Remorquage Désertique — Grand Sud ({currency})
            </label>
            <input
              id="towingSaharaInput"
              type="number"
              min={0}
              step={1000}
              value={formState.towingSurchargeSaharaDzd}
              onChange={(e) => onUpdateField('towingSurchargeSaharaDzd', Number(e.target.value))}
              style={settingsInputStyle}
            />
            <span style={settingsHelperStyle}>Tarif appliqué lors d&apos;avaries en zone désertique (Ouargla, Hassi Messaoud, Tamanrasset...).</span>
          </div>

          <div>
            <label htmlFor="dailyImmobInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--df-text-main)', marginBottom: '6px' }}>
              Coût Journalier d&apos;Immobilisation Véhicule ({currency} / jour)
            </label>
            <input
              id="dailyImmobInput"
              type="number"
              min={0}
              step={1000}
              value={formState.dailyImmobilizationCostDzd}
              onChange={(e) => onUpdateField('dailyImmobilizationCostDzd', Number(e.target.value))}
              style={settingsInputStyle}
            />
            <span style={settingsHelperStyle}>Perte d&apos;exploitation journalière directe due à l&apos;immobilisation forcée d&apos;un véhicule.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

