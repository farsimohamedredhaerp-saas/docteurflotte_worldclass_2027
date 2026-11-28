import type React from 'react';
import type { EngineRuleCategory, EngineRuleCode } from '@docteurflotte/contracts';

export type SettingsTab = 'regional' | 'operational' | 'economic' | 'data' | 'engine-rules';

export interface TenantSettingsFormState {
  currency: string;
  measurementSystem: 'METRIC' | 'IMPERIAL';
  timezone: string;
  dateFormat: string;
  warningKm: number;
  warningHours: number;
  noticeDays: number;
  rollbackToleranceKm: number;
  dailyKmExcessThreshold: number;
  hourlyLaborRate: number;
  approvalExpenseThreshold: number;
  inactionRiskMultiplier: number;
  referenceFuelPricePerLiter: number;
  towingBaseRateTellDzd: number;
  towingSurchargeSaharaDzd: number;
  dailyImmobilizationCostDzd: number;
}

export interface EditingRuleState {
  code: EngineRuleCode;
  key: string;
  value: string;
  category: EngineRuleCategory;
}

export const settingsInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '11px 14px',
  borderRadius: '8px',
  backgroundColor: 'var(--df-bg-surface-2)',
  border: '1px solid var(--df-border-subtle)',
  color: 'var(--df-text-main)',
  fontSize: '14px',
  outline: 'none',
  boxSizing: 'border-box',
};

export const settingsHelperStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '11px',
  color: 'var(--df-text-muted)',
  marginTop: '5px',
};

