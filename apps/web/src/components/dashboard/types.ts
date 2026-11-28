import type { Asset } from '@docteurflotte/contracts';
import type { DashboardFilterId } from '../../lib/domain/fleet.constants';

export interface DecisionItemTelemetry {
  lastPing: string;
  ignition: 'ON' | 'OFF';
  gpsFix: boolean;
  currentSpeed: number;
}

export interface DecisionItem {
  id: string;
  assetId: string;
  assetName: string;
  assetCategory: string;
  urgency: 'danger' | 'warning' | 'info';
  anomalyTitle: string;
  anomalyDescription: string;
  costEstimate: string;
  costInactionEstimate?: string;
  confidenceScore: number;
  isDemo: boolean;
  telemetryDetails: DecisionItemTelemetry;
  ruleId?: string;
  ruleVersion?: string;
}

export interface DashboardSessionState {
  token: string | null;
  tenantName?: string;
  userId?: string;
  userEmail?: string;
}

export interface NotificationState {
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export type { DashboardFilterId };

