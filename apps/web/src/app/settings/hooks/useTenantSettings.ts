'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AuthClient } from '../../../lib/api-auth';
import { EngineRulesClient } from '../../../lib/api-engine-rules';
import type {
  EngineRuleCode,
  EngineRuleConfigEntry,
  TenantSettings,
} from '@docteurflotte/contracts';
import type { EditingRuleState, TenantSettingsFormState } from '../types';

const INITIAL_FORM_STATE: TenantSettingsFormState = {
  currency: 'DZD',
  measurementSystem: 'METRIC',
  timezone: 'Africa/Algiers',
  dateFormat: 'DD/MM/YYYY',
  warningKm: 1000,
  warningHours: 50,
  noticeDays: 15,
  rollbackToleranceKm: 0,
  dailyKmExcessThreshold: 800,
  hourlyLaborRate: 1500,
  approvalExpenseThreshold: 100000,
  inactionRiskMultiplier: 3.5,
  referenceFuelPricePerLiter: 29.0,
  towingBaseRateTellDzd: 35000,
  towingSurchargeSaharaDzd: 75000,
  dailyImmobilizationCostDzd: 25000,
};

export function useTenantSettings(isDemoMode: boolean) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [tenantName, setTenantName] = useState('Mon Organisation');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [formState, setFormState] = useState<TenantSettingsFormState>(INITIAL_FORM_STATE);
  const [dataOrigin, setDataOrigin] = useState<string>('DEMO');
  const [isPurging, setIsPurging] = useState(false);

  const [rulesList, setRulesList] = useState<EngineRuleConfigEntry[]>([]);
  const [isUpdatingRule, setIsUpdatingRule] = useState(false);

  const feedbackTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showFeedback = useCallback(
    (type: 'success' | 'error', message: string, autoClearMs?: number) => {
      if (feedbackTimeoutRef.current) clearTimeout(feedbackTimeoutRef.current);
      setFeedback({ type, message });
      if (autoClearMs) {
        feedbackTimeoutRef.current = setTimeout(() => {
          setFeedback(null);
          feedbackTimeoutRef.current = null;
        }, autoClearMs);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (feedbackTimeoutRef.current) clearTimeout(feedbackTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const session = AuthClient.getSession();
    if (!session.token) {
      router.push('/login');
      return undefined;
    }

    setToken(session.token);
    if (session.tenant?.name) {
      setTenantName(session.tenant.name);
    }

    AuthClient.getSettings(session.token)
      .then((settings: TenantSettings) => {
        if (!active) return;
        setFormState((prev) => ({
          ...prev,
          currency: settings.currency || 'DZD',
          measurementSystem: settings.measurementSystem || 'METRIC',
          timezone: settings.branding?.timezone || 'Africa/Algiers',
          dateFormat: settings.branding?.dateFormat || 'DD/MM/YYYY',
          warningKm: settings.alertThresholds?.maintenanceWarningKm ?? 1000,
          warningHours: settings.alertThresholds?.maintenanceWarningHours ?? 50,
          noticeDays: settings.alertThresholds?.inspectionDaysNotice ?? 15,
          rollbackToleranceKm: settings.alertThresholds?.odometerRollbackToleranceKm ?? 0,
          dailyKmExcessThreshold: settings.alertThresholds?.dailyKmExcessThreshold ?? 800,
          hourlyLaborRate: settings.economicRates?.hourlyLaborRate ?? 1500,
          approvalExpenseThreshold: settings.economicRates?.approvalExpenseThreshold ?? 100000,
          inactionRiskMultiplier: settings.economicRates?.inactionRiskMultiplier ?? 3.5,
          referenceFuelPricePerLiter: settings.economicRates?.referenceFuelPricePerLiter ?? 29.0,
          towingBaseRateTellDzd: settings.economicRates?.towingBaseRateTellDzd ?? 35000,
          towingSurchargeSaharaDzd: settings.economicRates?.towingSurchargeSaharaDzd ?? 75000,
          dailyImmobilizationCostDzd: settings.economicRates?.dailyImmobilizationCostDzd ?? 25000,
        }));
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Impossible de charger les paramètres.';
        showFeedback('error', msg);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    EngineRulesClient.listRules(session.token)
      .then((rules) => {
        if (active) setRulesList(rules);
      })
      .catch(async () => {
        if (active && isDemoMode) {
          const { getSimulationEngineRules } = await import('@/lib/simulation-sandbox');
          if (active) setRulesList(await getSimulationEngineRules());
        }
      });

    return () => {
      active = false;
    };
  }, [router, isDemoMode, showFeedback]);

  const updateField = useCallback(
    <K extends keyof TenantSettingsFormState>(key: K, value: TenantSettingsFormState[K]) => {
      setFormState((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const saveSettings = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!token) return;
      setIsSaving(true);
      setFeedback(null);

      try {
        await AuthClient.updateSettings(
          {
            currency: formState.currency,
            measurementSystem: formState.measurementSystem,
            branding: { timezone: formState.timezone, dateFormat: formState.dateFormat },
            alertThresholds: {
              maintenanceWarningKm: Number(formState.warningKm),
              maintenanceWarningHours: Number(formState.warningHours),
              inspectionDaysNotice: Number(formState.noticeDays),
              odometerRollbackToleranceKm: Number(formState.rollbackToleranceKm),
              dailyKmExcessThreshold: Number(formState.dailyKmExcessThreshold),
            },
            economicRates: {
              hourlyLaborRate: Number(formState.hourlyLaborRate),
              approvalExpenseThreshold: Number(formState.approvalExpenseThreshold),
              inactionRiskMultiplier: Number(formState.inactionRiskMultiplier),
              referenceFuelPricePerLiter: Number(formState.referenceFuelPricePerLiter),
              towingBaseRateTellDzd: Number(formState.towingBaseRateTellDzd),
              towingSurchargeSaharaDzd: Number(formState.towingSurchargeSaharaDzd),
              dailyImmobilizationCostDzd: Number(formState.dailyImmobilizationCostDzd),
            },
          },
          token
        );

        showFeedback('success', 'Paramètres personnalisés enregistrés avec succès sous PostgreSQL RLS.', 5000);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de la sauvegarde des paramètres.';
        showFeedback('error', msg);
      } finally {
        setIsSaving(false);
      }
    },
    [token, formState, showFeedback]
  );

  const saveRuleParam = useCallback(
    async (editingRule: EditingRuleState): Promise<boolean> => {
      if (!token) return false;
      setIsUpdatingRule(true);
      try {
        let parsedValue: unknown = editingRule.value;
        try {
          parsedValue = JSON.parse(editingRule.value);
        } catch {
          // Keep raw string if not JSON
        }

        await EngineRulesClient.setTenantParam(
          {
            ruleCategory: editingRule.category,
            ruleCode: editingRule.code,
            paramKey: editingRule.key,
            paramValue: parsedValue,
          },
          token
        );

        showFeedback('success', `Paramètre [${editingRule.key}] mis à jour avec succès.`);
        const updated = await EngineRulesClient.listRules(token);
        setRulesList(updated);
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de la mise à jour du paramètre.';
        showFeedback('error', msg);
        return false;
      } finally {
        setIsUpdatingRule(false);
      }
    },
    [token, showFeedback]
  );

  const resetRuleParam = useCallback(
    async (ruleCode: EngineRuleCode, paramKey: string) => {
      if (!token) return;
      try {
        await EngineRulesClient.resetTenantParam(ruleCode, paramKey, token);
        showFeedback('success', `Paramètre [${paramKey}] rétabli au standard national Algérie.`);
        const updated = await EngineRulesClient.listRules(token);
        setRulesList(updated);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec du rétablissement du paramètre.';
        showFeedback('error', msg);
      }
    },
    [token, showFeedback]
  );

  const purgeDemoData = useCallback(async () => {
    if (!token) return;
    setIsPurging(true);
    setFeedback(null);

    try {
      const res = await AuthClient.purgeDemo(token);
      setDataOrigin(res.dataOrigin);
      showFeedback('success', res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Échec de la purge démo.';
      showFeedback('error', msg);
    } finally {
      setIsPurging(false);
    }
  }, [token, showFeedback]);

  return {
    tenantName,
    isLoading,
    isSaving,
    feedback,
    formState,
    updateField,
    dataOrigin,
    isPurging,
    rulesList,
    isUpdatingRule,
    saveSettings,
    saveRuleParam,
    resetRuleParam,
    purgeDemoData,
  };
}

