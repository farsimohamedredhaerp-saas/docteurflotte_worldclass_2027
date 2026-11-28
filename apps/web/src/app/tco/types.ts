export interface AssetTcoRecord {
  id: string;
  registrationNumber: string;
  makeModel: string;
  category: 'PL_TRACTEUR' | 'PL_BENNE' | 'ENGIN_BTP' | 'VUL_UTILITAIRE';
  categoryLabel: string;
  kmOrHoursPeriod: number;
  unitType: 'km' | 'h';
  fuelCostDzd: number;
  maintenanceCostDzd: number;
  driverCostDzd: number;
  tiresAndOtherDzd: number;
  totalCostDzd: number;
  costPerUnitDzd: number;
  targetBudgetPerUnitDzd: number;
  variancePercent: number;
  status: 'OPTIMAL' | 'ON_TRACK' | 'OVER_BUDGET';
}

export type TcoViewMode = 'ANALYTICAL' | 'COST_TWIN';
export type TcoStatusFilter = 'ALL' | 'OPTIMAL' | 'ON_TRACK' | 'OVER_BUDGET';

