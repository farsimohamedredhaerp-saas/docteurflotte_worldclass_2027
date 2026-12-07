import { afterEach, describe, expect, it, vi } from 'vitest';
import { ControlChainClient } from '../lib/api-control-chain';
import { getSimulationControlChainData } from '../lib/simulation-sandbox';

describe('Control Chain Governance Client & Sandbox', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('charge les données de simulation 9 étapes uniquement via getSimulationControlChainData()', async () => {
    const sim = await getSimulationControlChainData();
    expect(sim.evidence.length).toBeGreaterThan(0);
    expect(sim.ruleManifest.activeCount).toBeGreaterThan(0);
    expect(sim.ruleExecutions.length).toBeGreaterThan(0);
    expect(sim.tdoe.tdoeRatio).toBeGreaterThan(0);
    expect(sim.correlations.length).toBeGreaterThan(0);
    expect(sim.controlCases.length).toBeGreaterThan(0);
    expect(sim.actions.length).toBeGreaterThan(0);
    expect(sim.outcomes.length).toBeGreaterThan(0);
    expect(sim.reviews.length).toBeGreaterThan(0);
    expect(sim.ruleChanges.length).toBeGreaterThan(0);
    expect(sim.ruleChanges[0].autoApplyForbidden).toBe(true);
  });

  it('interroge les endpoints réels authentifiés sans injecter de mock en production', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/decisions/tdoe')) {
        return new Response(
          JSON.stringify({
            tdoeRatio: 0.9,
            actionRate: 0.95,
            faultRate: 0.05,
            emittedCount: 10,
            actionedCount: 9,
            operationalFaultCount: 0,
            isTargetAchieved: true,
            isCriticalBreach: false,
            computedAt: '2026-12-04T08:00:00.000Z',
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/decisions/rule-manifest')) {
        return new Response(JSON.stringify({ total: 1, activeCount: 1, rules: [] }), { status: 200 });
      }
      if (url.endsWith('/actions/outbox/health')) {
        return new Response(
          JSON.stringify({
            pendingCount: 0,
            retryScheduledCount: 0,
            processingCount: 0,
            publishedCount: 12,
            deadLetterCount: 0,
            oldestPendingAgeSeconds: 0,
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const snapshot = await ControlChainClient.fetchSnapshot('jwt-token-test');
    expect(snapshot.tdoe.tdoeRatio).toBe(0.9);
    expect(snapshot.outboxHealth.publishedCount).toBe(12);
    expect(snapshot.evidence).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(15);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/learning/rule-changes'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer jwt-token-test' }),
      }),
    );
  });
});
