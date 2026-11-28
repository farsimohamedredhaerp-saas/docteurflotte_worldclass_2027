'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { fetchFleetTcoSummary, fetchFleetCostTwin } from '../../../lib/api-tco';
import { AuthClient } from '../../../lib/api-auth';
import type { CostTwinSummary } from '@docteurflotte/contracts';
import type { AssetTcoRecord, TcoStatusFilter } from '../types';

export function useTcoData(isDemoMode: boolean) {
  const [tcoRecords, setTcoRecords] = useState<AssetTcoRecord[]>([]);
  const [costTwins, setCostTwins] = useState<CostTwinSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<TcoStatusFilter>('ALL');
  const [notification, setNotification] = useState<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const notify = useCallback((msg: string, durationMs = 5000) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setNotification(msg);
    timeoutRef.current = setTimeout(() => {
      setNotification(null);
      timeoutRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setIsLoading(true);

    if (isDemoMode) {
      import('@/lib/simulation-sandbox')
        .then((sandbox) => {
          if (!active) return;
          setTcoRecords(sandbox.MOCK_SANDBOX_TCO);
          setCostTwins(sandbox.MOCK_SANDBOX_COST_TWINS);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    } else {
      const session = AuthClient.getSession();
      Promise.all([
        fetchFleetTcoSummary(session.token || undefined).catch(() => []),
        fetchFleetCostTwin(session.token || undefined).catch(() => []),
      ])
        .then(([summaries, twins]) => {
          if (!active) return;
          setCostTwins(twins);
          const records: AssetTcoRecord[] = summaries.map((s) => {
            const isEngin = s.category === 'ENGIN_BTP' || s.engineHoursRun > 0;
            return {
              id: s.assetId,
              registrationNumber: s.assetCode,
              makeModel: s.assetCode,
              category: isEngin ? 'ENGIN_BTP' : 'PL_BENNE',
              categoryLabel: s.category || (isEngin ? 'Engin BTP' : 'Poids Lourd'),
              kmOrHoursPeriod: isEngin ? s.engineHoursRun : s.distanceKmRun,
              unitType: isEngin ? 'h' : 'km',
              fuelCostDzd: s.fuelCostNaftalDzd,
              maintenanceCostDzd: s.maintenancePartsCostDzd + s.maintenanceLaborCostDzd,
              driverCostDzd: 65000,
              tiresAndOtherDzd: s.tiresAndWearCostDzd + s.highwayTollsDzd,
              totalCostDzd: s.totalDirectCostDzd,
              costPerUnitDzd: isEngin ? s.actualCostPerHourDzd : s.actualCostPerKmDzd,
              targetBudgetPerUnitDzd: isEngin ? 250 : 75.0,
              variancePercent: s.variancePct,
              status: s.isOverTargetBudget ? 'OVER_BUDGET' : s.variancePct < -5 ? 'OPTIMAL' : 'ON_TRACK',
            };
          });
          setTcoRecords(records);
        })
        .catch(() => {
          if (!active) return;
          setTcoRecords([]);
          setCostTwins([]);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [isDemoMode]);

  const statusCounts = useMemo(() => {
    let optimal = 0;
    let onTrack = 0;
    let overBudget = 0;
    for (const r of tcoRecords) {
      if (r.status === 'OPTIMAL') optimal++;
      else if (r.status === 'ON_TRACK') onTrack++;
      else if (r.status === 'OVER_BUDGET') overBudget++;
    }
    return { total: tcoRecords.length, optimal, onTrack, overBudget };
  }, [tcoRecords]);

  const filteredData = useMemo(() => {
    return tcoRecords.filter((item) => {
      if (selectedCategory !== 'ALL' && !item.category.startsWith(selectedCategory)) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      return true;
    });
  }, [tcoRecords, selectedCategory, statusFilter]);

  const saveRecord = useCallback(
    (formState: Partial<AssetTcoRecord>, editingRecord: AssetTcoRecord | null): boolean => {
      if (!formState.registrationNumber || !formState.kmOrHoursPeriod) {
        notify('Erreur : Veuillez renseigner l\'immatriculation et l\'usage.');
        return false;
      }

      const fuel = Number(formState.fuelCostDzd) || 0;
      const maint = Number(formState.maintenanceCostDzd) || 0;
      const driver = Number(formState.driverCostDzd) || 0;
      const other = Number(formState.tiresAndOtherDzd) || 0;
      const total = fuel + maint + driver + other;
      const usage = Number(formState.kmOrHoursPeriod) || 1;
      const costPerUnit = Number((total / usage).toFixed(1));
      const target = Number(formState.targetBudgetPerUnitDzd) || costPerUnit;
      const variance = Number((((costPerUnit - target) / target) * 100).toFixed(1));

      let status: AssetTcoRecord['status'] = 'ON_TRACK';
      if (variance < -3) status = 'OPTIMAL';
      else if (variance > 3) status = 'OVER_BUDGET';

      if (editingRecord) {
        setTcoRecords((prev) =>
          prev.map((r) =>
            r.id === editingRecord.id
              ? {
                  ...r,
                  ...formState,
                  totalCostDzd: total,
                  costPerUnitDzd: costPerUnit,
                  variancePercent: variance,
                  status,
                }
              : r
          )
        );
        notify(`Fiche TCO de ${formState.registrationNumber} mise à jour.`);
      } else {
        const newRec: AssetTcoRecord = {
          id: `tco-${Date.now().toString().slice(-4)}`,
          registrationNumber: formState.registrationNumber || '',
          makeModel: formState.makeModel || 'Véhicule',
          category: formState.category || 'PL_BENNE',
          categoryLabel: formState.categoryLabel || 'Poids Lourds',
          kmOrHoursPeriod: usage,
          unitType: formState.unitType || 'km',
          fuelCostDzd: fuel,
          maintenanceCostDzd: maint,
          driverCostDzd: driver,
          tiresAndOtherDzd: other,
          totalCostDzd: total,
          costPerUnitDzd: costPerUnit,
          targetBudgetPerUnitDzd: target,
          variancePercent: variance,
          status,
        };
        setTcoRecords((prev) => [newRec, ...prev]);
        notify(`Nouvelle fiche TCO créée pour ${newRec.registrationNumber}`);
      }
      return true;
    },
    [notify]
  );

  const deleteRecord = useCallback(
    (id: string, plate: string) => {
      setTcoRecords((prev) => prev.filter((r) => r.id !== id));
      notify(`ℹ Fiche TCO supprimée pour ${plate}`, 4000);
    },
    [notify]
  );

  return {
    tcoRecords,
    costTwins,
    isLoading,
    selectedCategory,
    setSelectedCategory,
    statusFilter,
    setStatusFilter,
    statusCounts,
    filteredData,
    notification,
    saveRecord,
    deleteRecord,
  };
}

