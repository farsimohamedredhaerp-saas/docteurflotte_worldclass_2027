'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { DecisionRecommendation } from '@docteurflotte/contracts';
import { DASHBOARD_FILTERS, DashboardFilterId, FLEET_CONSTANTS } from '../../../lib/domain/fleet.constants';
import type { DecisionItem } from '../types';

interface UseExecutiveDecisionsOptions {
  token: string | null;
  isDemoMode: boolean;
  demoDecisions?: DecisionItem[];
}

function mapRecommendationToDecisionItem(rec: DecisionRecommendation): DecisionItem {
  return {
    id: rec.id,
    assetId: rec.assetId,
    assetName: rec.assetName,
    assetCategory: rec.assetCategory,
    urgency: (rec.urgency as 'danger' | 'warning' | 'info') || 'info',
    anomalyTitle: rec.title,
    anomalyDescription: rec.description,
    costEstimate: `${(rec.estimatedActionCost || 0).toLocaleString('fr-FR')} DA`,
    costInactionEstimate: `${(rec.costInactionRisk || 0).toLocaleString('fr-FR')} DA (Risque d'inaction)`,
    confidenceScore: rec.confidenceScore || 90,
    isDemo: false,
    telemetryDetails: {
      lastPing: '< 5 min',
      ignition: 'ON',
      gpsFix: true,
      currentSpeed: 0,
    },
    ruleId: rec.ruleId,
    ruleVersion: rec.ruleVersion,
  };
}

export function useExecutiveDecisions({
  token,
  isDemoMode,
  demoDecisions,
}: UseExecutiveDecisionsOptions) {
  const [decisions, setDecisions] = useState<DecisionItem[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<DashboardFilterId>('ALL');
  const [notification, setNotification] = useState<string | null>(null);
  const [dismissModalDecision, setDismissModalDecision] = useState<DecisionItem | null>(null);
  const [isDismissModalOpen, setIsDismissModalOpen] = useState<boolean>(false);
  const notificationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const showNotification = useCallback((msg: string, timeoutMs: number = FLEET_CONSTANTS.NOTIFICATION_TIMEOUT_MS) => {
    if (notificationTimeoutRef.current) {
      clearTimeout(notificationTimeoutRef.current);
    }
    setNotification(msg);
    notificationTimeoutRef.current = setTimeout(() => {
      setNotification(null);
      notificationTimeoutRef.current = null;
    }, timeoutMs);
  }, []);

  const clearNotification = useCallback(() => {
    if (notificationTimeoutRef.current) {
      clearTimeout(notificationTimeoutRef.current);
      notificationTimeoutRef.current = null;
    }
    setNotification(null);
  }, []);

  useEffect(() => {
    return () => {
      if (notificationTimeoutRef.current) {
        clearTimeout(notificationTimeoutRef.current);
      }
    };
  }, []);

  // Synchronisation en mode Démo
  useEffect(() => {
    if (isDemoMode && demoDecisions) {
      setDecisions(demoDecisions);
    }
  }, [isDemoMode, demoDecisions]);

  // Chargement en mode Réel
  useEffect(() => {
    if (isDemoMode) return undefined;
    if (!token) {
      setDecisions([]);
      return undefined;
    }

    const controller = new AbortController();
    fetch(`${API_URL}/decisions?status=PENDING`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error('Erreur de récupération des décisions');
        return res.json();
      })
      .then((data: DecisionRecommendation[]) => {
        if (Array.isArray(data)) {
          setDecisions(data.map(mapRecommendationToDecisionItem));
        } else {
          setDecisions([]);
        }
      })
      .catch((err: unknown) => {
        if ((err as Error).name === 'AbortError') return;
        setDecisions([]);
      });

    return () => {
      controller.abort();
    };
  }, [API_URL, isDemoMode, token]);

  const handleApprove = useCallback(
    async (decision: DecisionItem) => {
      if (!isDemoMode && token) {
        try {
          const res = await fetch(`${API_URL}/decisions/${decision.id}/approve`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ notes: 'Validation depuis le tableau de bord exécutif' }),
          });

          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            showNotification(errJson.message || 'Erreur lors de la validation de la décision.');
            return;
          }
        } catch {
          showNotification('Impossible de contacter le serveur de décisions.');
          return;
        }
      }

      setDecisions((prev) => prev.filter((d) => d.id !== decision.id));
      showNotification(
        `Ordre de Travail généré pour ${decision.assetName} (${decision.assetId}) — Économie potentielle : ${
          decision.costInactionEstimate || decision.costEstimate
        }`
      );
    },
    [API_URL, isDemoMode, token, showNotification]
  );

  const openDismissModal = useCallback((decision: DecisionItem) => {
    setDismissModalDecision(decision);
    setIsDismissModalOpen(true);
  }, []);

  const closeDismissModal = useCallback(() => {
    setDismissModalDecision(null);
    setIsDismissModalOpen(false);
  }, []);

  const handleDismissConfirm = useCallback(
    async (reason: string) => {
      if (!dismissModalDecision) return;
      const decision = dismissModalDecision;

      if (!isDemoMode && token) {
        try {
          const res = await fetch(`${API_URL}/decisions/${decision.id}/dismiss`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ reason: reason.trim() }),
          });

          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            showNotification(errJson.message || 'Erreur lors du report de la recommandation.');
            return;
          }
        } catch {
          showNotification('Impossible de contacter le serveur pour reporter la décision.');
          return;
        }
      }

      setDecisions((prev) => prev.filter((d) => d.id !== decision.id));
      closeDismissModal();
      showNotification(`Recommandation ${decision.id} différée avec motif d'exploitation.`);
    },
    [API_URL, isDemoMode, token, dismissModalDecision, closeDismissModal, showNotification]
  );

  const handleResetDemo = useCallback(() => {
    if (demoDecisions) {
      setDecisions(demoDecisions);
      showNotification('Données de démonstration réinitialisées avec succès.', FLEET_CONSTANTS.NOTIFICATION_SHORT_TIMEOUT_MS);
    }
  }, [demoDecisions, showNotification]);

  const filteredDecisions = useMemo(() => {
    if (selectedFilter === 'ALL') return decisions;

    const filterDef = DASHBOARD_FILTERS.find((f) => f.id === selectedFilter);
    if (!filterDef) return decisions;

    return decisions.filter((d) => {
      // 1. Correspondance exacte sur les catégories du contrat si définies
      if (filterDef.assetCategories && filterDef.assetCategories.length > 0) {
        const matchesCategory = filterDef.assetCategories.some(
          (cat) => cat.toLowerCase() === d.assetCategory.toLowerCase()
        );
        if (matchesCategory) return true;
      }

      // 2. Correspondance sur les libellés historiques (ex: 'Poids Lourds', 'Engins BTP')
      if (filterDef.legacyCategoryNames && filterDef.legacyCategoryNames.length > 0) {
        return filterDef.legacyCategoryNames.includes(d.assetCategory);
      }

      return false;
    });
  }, [decisions, selectedFilter]);

  return {
    decisions,
    filteredDecisions,
    selectedFilter,
    setSelectedFilter,
    notification,
    clearNotification,
    handleApprove,
    openDismissModal,
    closeDismissModal,
    handleDismissConfirm,
    handleResetDemo,
    isDismissModalOpen,
    dismissModalDecision,
  };
}
