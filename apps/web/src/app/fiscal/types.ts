export type FiscalTabId =
  | 'overview'
  | 'documents'
  | 'ledger'
  | 'profile'
  | 'seals'
  | 'e-invoicing'
  | 'export-partner';

export type PartnerExportFormat = 'PC_COMPTA_DGI' | 'ODOO_ALMAWARID_JSON' | 'SAGE_CSV';

export type CnrcFiscalSegment = 'PRODUCTION' | 'BTPH_TOURISME' | 'COMMERCE_SERVICES';

export interface FiscalMetricsSummary {
  totalDzd: number;
  tvaDeductibleDzd: number;
  tvaExcludedDzd: number;
  tvaCollecteeDzd: number;
  missingPiecesCount: number;
  totalCount: number;
}

