'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { AuthClient } from '@/lib/api-auth';
import { FiscalClient } from '@/lib/api-fiscal';
import { AssetClient } from '@/lib/api-assets';
import type {
  TenantFiscalProfile,
  TenantCnrcActivity,
  FiscalDocument,
  FiscalDeclarationDraft,
  FiscalAuditSeal,
  Asset,
  EInvoicingReadinessReport,
  PartnerAccountingExport,
  LedgerEntry,
  ScfTrialBalance,
} from '@docteurflotte/contracts';
import type { CnrcFiscalSegment, FiscalMetricsSummary, PartnerExportFormat } from '../types';

export function useFiscalComplianceData(isDemoMode: boolean) {
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<TenantFiscalProfile | null>(null);
  const [cnrcActivities, setCnrcActivities] = useState<TenantCnrcActivity[]>([]);
  const [documents, setDocuments] = useState<FiscalDocument[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [draft, setDraft] = useState<FiscalDeclarationDraft | null>(null);
  const [seals, setSeals] = useState<FiscalAuditSeal[]>([]);
  const [eInvoicingReport, setEInvoicingReport] = useState<EInvoicingReadinessReport | null>(null);
  const [trialBalance, setTrialBalance] = useState<ScfTrialBalance | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  useEffect(() => {
    const session = AuthClient.getSession();
    if (session?.token) {
      setToken(session.token);
    } else {
      setLoading(false);
    }
  }, []);

  const loadAllData = useCallback(
    async (jwt: string, isActive: () => boolean = () => true) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [
          profData,
          cnrcData,
          docsData,
          assetsData,
          draftData,
          sealsData,
          eInvData,
          tbData,
          ledgerData,
        ] = await Promise.all([
          FiscalClient.getProfile(jwt).catch(() => null),
          FiscalClient.getCnrcActivities(jwt).catch(() => []),
          FiscalClient.listDocuments(jwt).catch(() => []),
          AssetClient.listAssets(jwt).catch(() => []),
          FiscalClient.getDeclarationDraft(currentYear, currentMonth, jwt).catch(() => null),
          FiscalClient.listSeals(jwt).catch(() => []),
          FiscalClient.getEInvoicingReadiness(jwt).catch(() => null),
          FiscalClient.getTrialBalance(currentYear, jwt, currentMonth).catch(() => null),
          FiscalClient.getGeneralLedger(jwt, { year: currentYear, month: currentMonth }).catch(() => []),
        ]);

        if (!isActive()) return;

        setProfile(profData);
        setCnrcActivities(cnrcData);
        setDocuments(docsData);
        setAssets(assetsData);
        setDraft(draftData);
        setSeals(sealsData);

        if (tbData) {
          setTrialBalance(tbData);
        } else if (isDemoMode) {
          const { getSimulationTrialBalance } = await import('@/lib/simulation-sandbox');
          if (isActive()) setTrialBalance(await getSimulationTrialBalance());
        }

        if (ledgerData && ledgerData.length > 0) {
          setLedgerEntries(ledgerData);
        } else if (isDemoMode) {
          const { getSimulationGeneralLedger } = await import('@/lib/simulation-sandbox');
          if (isActive()) setLedgerEntries(await getSimulationGeneralLedger());
        }

        if (eInvData) {
          setEInvoicingReport(eInvData);
        } else if (isDemoMode) {
          const { getSimulationEInvoicingReport } = await import('@/lib/simulation-sandbox');
          const demoReport = await getSimulationEInvoicingReport();
          if (isActive()) setEInvoicingReport(demoReport);
        }
      } catch (err: unknown) {
        if (!isActive()) return;
        const msg = err instanceof Error ? err.message : 'Erreur lors du chargement des données fiscales.';
        setErrorMsg(msg);
      } finally {
        if (isActive()) setLoading(false);
      }
    },
    [currentYear, currentMonth, isDemoMode]
  );

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    loadAllData(token, () => active);
    return () => {
      active = false;
    };
  }, [token, loadAllData]);

  const metrics = useMemo<FiscalMetricsSummary>(() => {
    let totalDzd = 0;
    let tvaDeductibleDzd = 0;
    let tvaExcludedDzd = 0;
    let tvaCollecteeDzd = 0;
    const missingPiecesCount = draft?.missingReceiptsCount || 0;

    documents.forEach((doc) => {
      const isSales =
        doc.documentType === 'CONTRAT_LOCATION' ||
        doc.documentType === 'FACTURE_CLIENT' ||
        doc.documentType === 'SITUATION_TRAVAUX';

      if (isSales) {
        tvaCollecteeDzd += Number(doc.vatAmountDzd || 0);
      } else {
        totalDzd += Number(doc.totalTtcDzd || 0);
        if (doc.isVatDeductible) {
          tvaDeductibleDzd += Number(doc.vatAmountDzd || 0);
        } else {
          tvaExcludedDzd += Number(doc.vatAmountDzd || 0);
        }
      }
    });

    return {
      totalDzd,
      tvaDeductibleDzd,
      tvaExcludedDzd,
      tvaCollecteeDzd,
      missingPiecesCount,
      totalCount: documents.length,
    };
  }, [documents, draft]);

  const assetMap = useMemo(() => {
    const map = new Map<string, Asset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  const addCnrcActivity = useCallback(
    async (payload: { cnrcCode: string; activityLabel: string; fiscalSegment: CnrcFiscalSegment }) => {
      if (!token) return false;
      try {
        const created = await FiscalClient.createCnrcActivity(
          {
            cnrcCode: payload.cnrcCode.trim(),
            activityLabel: payload.activityLabel.trim(),
            fiscalSegment: payload.fiscalSegment,
            isPrimary: cnrcActivities.length === 0,
          },
          token
        );
        setCnrcActivities((prev) => [...prev, created]);
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de l\'ajout de l\'activité CNRC';
        setErrorMsg(msg);
        return false;
      }
    },
    [token, cnrcActivities.length]
  );

  const deleteCnrcActivity = useCallback(
    async (id: string) => {
      if (!token) return;
      try {
        await FiscalClient.deleteCnrcActivity(id, token);
        setCnrcActivities((prev) => prev.filter((a) => a.id !== id));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de la suppression de l\'activité CNRC';
        setErrorMsg(msg);
      }
    },
    [token]
  );

  const exportPartnerAccounting = useCallback(
    async (format: PartnerExportFormat, year: number, month: number): Promise<PartnerAccountingExport | null> => {
      if (!token) return null;
      try {
        return await FiscalClient.exportPartnerAccounting(format, year, month, token);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de l\'export comptable';
        setErrorMsg(msg);
        return null;
      }
    },
    [token]
  );

  return {
    token,
    loading,
    profile,
    cnrcActivities,
    documents,
    assets,
    assetMap,
    draft,
    seals,
    eInvoicingReport,
    trialBalance,
    ledgerEntries,
    metrics,
    errorMsg,
    currentYear,
    currentMonth,
    refresh: () => token && loadAllData(token),
    addCnrcActivity,
    deleteCnrcActivity,
    exportPartnerAccounting,
  };
}

