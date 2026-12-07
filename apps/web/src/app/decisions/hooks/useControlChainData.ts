'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDemoMode } from '@/context/DemoModeContext';
import {
  ControlChainClient,
  type ControlChainSnapshot,
} from '@/lib/api-control-chain';
import { getSimulationControlChainData } from '@/lib/simulation-sandbox';

export function useControlChainData(
  onNotify?: (message: string) => void,
) {
  const { isDemoMode, session } = useDemoMode();
  const [snapshot, setSnapshot] = useState<ControlChainSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const getToken = useCallback(
    () =>
      session.token ||
      (typeof window !== 'undefined' ? localStorage.getItem('token') : null),
    [session.token],
  );

  const fetchControlChain = useCallback(async () => {
    setIsLoading(true);
    if (isDemoMode) {
      try {
        const sim = await getSimulationControlChainData();
        setSnapshot(sim);
      } catch {
        setSnapshot(null);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const token = getToken();
    if (!token) {
      setSnapshot(null);
      setIsLoading(false);
      return;
    }

    try {
      const data = await ControlChainClient.fetchSnapshot(token);
      setSnapshot(data);
    } catch (err) {
      console.error('Erreur chargement chaîne de contrôle:', err);
      setSnapshot(null);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, isDemoMode]);

  useEffect(() => {
    void fetchControlChain();
  }, [fetchControlChain]);

  const runMutation = useCallback(
    async (
      actionKey: string,
      demoMessage: string,
      mutation: (token: string) => Promise<string>,
    ) => {
      if (isDemoMode) {
        onNotify?.(`${demoMessage} (Mode Simulation)`);
        return;
      }
      const token = getToken();
      if (!token) {
        onNotify?.('Connexion authentifiée requise pour exécuter cette action.');
        return;
      }
      setBusyActionId(actionKey);
      try {
        const msg = await mutation(token);
        onNotify?.(msg);
        await fetchControlChain();
      } catch (err: unknown) {
        onNotify?.(
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’exécution de l’action.',
        );
      } finally {
        setBusyActionId(null);
      }
    },
    [fetchControlChain, getToken, isDemoMode, onNotify],
  );

  const handleVerifyEvidence = useCallback(
    (evidenceId: string) =>
      runMutation(
        `ev-${evidenceId}`,
        'Preuve marquée VERIFIED dans le registre de démo.',
        async (token) => {
          await ControlChainClient.verifyEvidence(
            token,
            evidenceId,
            'Vérifiée depuis le Cockpit Chaîne Opposable',
          );
          return 'Preuve opérationnelle vérifiée et scellée.';
        },
      ),
    [runMutation],
  );

  const handleVerifyCausality = useCallback(
    (correlationId: string) =>
      runMutation(
        `corr-${correlationId}`,
        'Causalité confirmée (VERIFIED_CAUSALITY).',
        async (token) => {
          await ControlChainClient.verifyCorrelationCausality(
            token,
            correlationId,
            'Causalité vérifiée par supervision opérationnelle.',
            [],
          );
          return 'Causalité cross-signaux vérifiée avec succès.';
        },
      ),
    [runMutation],
  );

  const handleTransitionCase = useCallback(
    (caseId: string, targetStatus: string) =>
      runMutation(
        `case-${caseId}`,
        `Cas basculé vers ${targetStatus}.`,
        async (token) => {
          await ControlChainClient.transitionControlCase(token, caseId, {
            targetStatus,
            reasonFr: `Transition opérateur vers ${targetStatus}`,
          });
          return `Cas de contrôle passé à l’état ${targetStatus}.`;
        },
      ),
    [runMutation],
  );

  const handleProcessOutbox = useCallback(
    () =>
      runMutation(
        'outbox-process',
        'Lot outbox traité (simulation).',
        async (token) => {
          const res = await ControlChainClient.processOutboxBatch(token, 25);
          return `Outbox traité : ${res.published} publiés, ${res.retried} en retry, ${res.deadLettered} DLQ.`;
        },
      ),
    [runMutation],
  );

  const handleValidateReview = useCallback(
    (reviewId: string) =>
      runMutation(
        `rev-${reviewId}`,
        'Revue post-intervention validée.',
        async (token) => {
          await ControlChainClient.validateReview(token, reviewId);
          return 'Revue post-intervention validée et capitalisée.';
        },
      ),
    [runMutation],
  );

  const handleDecideRuleChange = useCallback(
    (requestId: string, decision: 'APPROVED' | 'REJECTED') =>
      runMutation(
        `rcr-${requestId}`,
        `Demande ${decision === 'APPROVED' ? 'approuvée' : 'rejetée'} (SoD vérifiée).`,
        async (token) => {
          await ControlChainClient.decideRuleChange(token, requestId, {
            decision,
            notesFr:
              decision === 'APPROVED'
                ? 'Approuvé après revue humaine et résultats vérifiés.'
                : 'Rejeté après analyse d’impact.',
          });
          return `Demande de changement de règle ${decision === 'APPROVED' ? 'approuvée' : 'rejetée'} (application manuelle requise).`;
        },
      ),
    [runMutation],
  );

  return {
    snapshot,
    isLoading,
    busyActionId,
    refresh: fetchControlChain,
    handleVerifyEvidence,
    handleVerifyCausality,
    handleTransitionCase,
    handleProcessOutbox,
    handleValidateReview,
    handleDecideRuleChange,
  };
}
