/**
 * Client API typé — Chaîne de Contrôle Opposable 9 Étapes (Gates 1 à 8)
 *
 * DATA -> EVIDENCE -> SIGNAL -> CORRELATION -> CONTROL CASE -> DECISION -> ACTION -> RESULT -> LEARNING
 */

const getApiBaseUrl = (): string =>
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function buildHeaders(token?: string | null, isJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function requestJson<T>(
  path: string,
  token?: string | null,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers: {
      ...buildHeaders(token, Boolean(options.body)),
      ...(options.headers as Record<string, string> | undefined),
    },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Erreur API (${res.status}) sur ${path}`);
  }

  return res.json();
}

export interface EvidenceRecordItem {
  id: string;
  sourceType: string;
  sourceRecordId: string;
  assetId?: string;
  eventId?: string;
  evidenceType: string;
  evidenceLevel: string;
  unit?: string;
  observedAt: string;
  validationStatus: string;
  qualityStatus: string;
  provenance: string;
  contentHash: string;
  reviewedByEmail?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface TelemetryQuarantineItem {
  id: string;
  provider: string;
  externalDeviceId?: string;
  assetId?: string;
  quarantineReason: string;
  observedAt?: string;
  status: string;
  createdAt: string;
}

export interface RuleManifestEntryItem {
  id: string;
  family: string;
  description: string;
  version: string;
  status: 'active' | 'planned' | 'deprecated';
  callSites: string[];
  minimumEvidenceLevel?: string;
  isLockedByLaw?: boolean;
  legalReference?: string;
}

export interface RuleManifestResponse {
  total: number;
  activeCount: number;
  rules: RuleManifestEntryItem[];
}

export interface SignalRuleExecutionItem {
  id: string;
  ruleId: string;
  ruleVersion: string;
  ruleFamily: string;
  assetId: string | null;
  evaluationTimestamp: string;
  sourceEventRef: string | null;
  evaluationResult: string;
  signalId: string | null;
  explanationFr: string | null;
  contentHash: string | null;
}

export interface TdoeSummaryItem {
  tdoeRatio: number;
  actionRate: number;
  faultRate: number;
  emittedCount: number;
  actionedCount: number;
  operationalFaultCount: number;
  isTargetAchieved: boolean;
  isCriticalBreach: boolean;
  computedAt: string;
}

export interface OperationalFaultItem {
  id: string;
  faultType: string;
  relatedDecisionId: string | null;
  relatedWorkOrderId: string | null;
  assetId: string | null;
  descriptionFr: string;
  reportedAt: string;
  isContested: boolean;
}

export interface SignalCorrelationItem {
  id: string;
  correlationCode: string;
  policyCode: string;
  assetId: string | null;
  componentDomain: string;
  relationshipClassification: 'POTENTIAL_RELATIONSHIP' | 'CORROBORATED_PATTERN' | 'VERIFIED_CAUSALITY';
  status: string;
  confidenceScore: number;
  evidenceQuality: string;
  signalCount: number;
  duplicateCount: number;
  windowStart: string;
  windowEnd: string;
  verifiedByEmail: string | null;
  causalityJustification: string | null;
  summaryFr: string;
}

export interface ControlCaseItem {
  id: string;
  caseCode: string;
  caseType: string;
  assetId: string | null;
  titleFr: string;
  descriptionFr: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: string;
  assignedToEmail: string | null;
  slaAcknowledgeDueAt: string;
  slaResolveDueAt: string;
  slaBreached: boolean;
  escalationLevel: number;
  escalatedToEmail: string | null;
  linkedWorkOrderId: string | null;
  linkedDecisionId: string | null;
  createdAt: string;
}

export interface DispatchHistoryItem {
  id: string;
  decisionCode: string;
  missionId: string;
  decisionVersion: number;
  decisionOutcome: string;
  requestedByEmail: string | null;
  assignedRegistrationPlate: string | null;
  persistedWorkOrderIds: string[];
  createdAt: string;
}

export interface OperationalActionItem {
  id: string;
  actionCode: string;
  actionType: string;
  titleFr: string;
  status: string;
  assetId: string | null;
  workOrderId: string | null;
  requestedByEmail: string | null;
  executedByEmail: string | null;
  verifiedByEmail: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface OutboxHealthItem {
  pendingCount: number;
  retryScheduledCount: number;
  processingCount: number;
  publishedCount: number;
  deadLetterCount: number;
  oldestPendingAgeSeconds: number;
}

export interface OperationalOutcomeItem {
  id: string;
  outcomeCode: string;
  outcomeCategory: string;
  status: 'EXPECTED' | 'REPORTED' | 'MEASURED' | 'VERIFIED' | 'REFUTED';
  assetId: string | null;
  workOrderId: string | null;
  expectedValue: number | null;
  expectedUnit: string | null;
  reportedValue: number | null;
  measuredValue: number | null;
  verifiedValue: number | null;
  repairVerifiedSuccessful: boolean | null;
  varianceVsExpected: number | null;
  verifiedByEmail: string | null;
  summaryFr: string;
  createdAt: string;
}

export interface RecurringFailureItem {
  componentDomain: string;
  rootCauseCategory: string;
  occurrenceCount: number;
  affectedAssetsCount: number;
  latestOccurrenceAt: string;
}

export interface PostInterventionReviewItem {
  id: string;
  reviewCode: string;
  outcomeId: string;
  componentDomain: string;
  rootCauseCategory: string;
  rootCauseAnalysisFr: string;
  lessonsLearnedFr: string;
  isRecurringFailure: boolean;
  recurrenceCount: number;
  status: 'DRAFT' | 'VALIDATED' | 'ARCHIVED';
  reviewerEmail: string | null;
  validatedByEmail: string | null;
  createdAt: string;
}

export interface RuleChangeRequestItem {
  id: string;
  requestCode: string;
  ruleId: string;
  currentRuleVersion: string;
  proposedRuleVersion: string;
  proposedChanges: Record<string, unknown>;
  justificationFr: string;
  originSource: string;
  autoApplyForbidden: boolean;
  status: 'PROPOSED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'APPLIED_MANUALLY';
  approvalVersion: number;
  requestedByEmail: string | null;
  approvedByEmail: string | null;
  approvalNotes: string | null;
  createdAt: string;
}

export interface ControlChainSnapshot {
  evidence: EvidenceRecordItem[];
  quarantine: TelemetryQuarantineItem[];
  ruleManifest: RuleManifestResponse;
  ruleExecutions: SignalRuleExecutionItem[];
  tdoe: TdoeSummaryItem;
  faults: OperationalFaultItem[];
  correlations: SignalCorrelationItem[];
  controlCases: ControlCaseItem[];
  dispatchHistory: DispatchHistoryItem[];
  actions: OperationalActionItem[];
  outboxHealth: OutboxHealthItem;
  outcomes: OperationalOutcomeItem[];
  recurringFailures: RecurringFailureItem[];
  reviews: PostInterventionReviewItem[];
  ruleChanges: RuleChangeRequestItem[];
}

export const ControlChainClient = {
  async fetchSnapshot(token: string): Promise<ControlChainSnapshot> {
    const safeGet = async <T>(path: string, fallback: T): Promise<T> => {
      try {
        return await requestJson<T>(path, token);
      } catch {
        return fallback;
      }
    };

    const [
      evidence,
      quarantine,
      ruleManifest,
      ruleExecutions,
      tdoe,
      faults,
      correlations,
      controlCases,
      dispatchHistory,
      actions,
      outboxHealth,
      outcomes,
      recurringFailures,
      reviews,
      ruleChanges,
    ] = await Promise.all([
      safeGet<EvidenceRecordItem[]>('/api/v1/evidence?limit=30', []),
      safeGet<TelemetryQuarantineItem[]>('/api/v1/evidence/quarantine?limit=20', []),
      safeGet<RuleManifestResponse>('/decisions/rule-manifest', {
        total: 0,
        activeCount: 0,
        rules: [],
      }),
      safeGet<SignalRuleExecutionItem[]>('/decisions/rule-executions?limit=30', []),
      safeGet<TdoeSummaryItem>('/decisions/tdoe', {
        tdoeRatio: 0,
        actionRate: 0,
        faultRate: 0,
        emittedCount: 0,
        actionedCount: 0,
        operationalFaultCount: 0,
        isTargetAchieved: false,
        isCriticalBreach: false,
        computedAt: new Date().toISOString(),
      }),
      safeGet<OperationalFaultItem[]>('/decisions/operational-faults?limit=20', []),
      safeGet<SignalCorrelationItem[]>('/correlations?limit=30', []),
      safeGet<ControlCaseItem[]>('/control-cases?limit=30', []),
      safeGet<DispatchHistoryItem[]>('/decisions/dispatch-history?limit=20', []),
      safeGet<OperationalActionItem[]>('/actions?limit=30', []),
      safeGet<OutboxHealthItem>('/actions/outbox/health', {
        pendingCount: 0,
        retryScheduledCount: 0,
        processingCount: 0,
        publishedCount: 0,
        deadLetterCount: 0,
        oldestPendingAgeSeconds: 0,
      }),
      safeGet<OperationalOutcomeItem[]>('/outcomes?limit=30', []),
      safeGet<RecurringFailureItem[]>('/learning/recurring-failures?minOccurrences=2', []),
      safeGet<PostInterventionReviewItem[]>('/learning/reviews?limit=20', []),
      safeGet<RuleChangeRequestItem[]>('/learning/rule-changes?limit=20', []),
    ]);

    return {
      evidence,
      quarantine,
      ruleManifest,
      ruleExecutions,
      tdoe,
      faults,
      correlations,
      controlCases,
      dispatchHistory,
      actions,
      outboxHealth,
      outcomes,
      recurringFailures,
      reviews,
      ruleChanges,
    };
  },

  verifyEvidence(token: string, evidenceId: string, notes: string) {
    return requestJson<EvidenceRecordItem>(`/api/v1/evidence/${evidenceId}/verify`, token, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  verifyCorrelationCausality(
    token: string,
    correlationId: string,
    justification: string,
    supportingEvidenceIds: string[],
  ) {
    return requestJson<SignalCorrelationItem>(`/correlations/${correlationId}/verify-causality`, token, {
      method: 'POST',
      body: JSON.stringify({ justification, supportingEvidenceIds }),
    });
  },

  reevaluateCorrelation(token: string, correlationId: string, reasonFr: string) {
    return requestJson<SignalCorrelationItem>(`/correlations/${correlationId}/reevaluate`, token, {
      method: 'POST',
      body: JSON.stringify({ reasonFr }),
    });
  },

  transitionControlCase(
    token: string,
    caseId: string,
    payload: {
      targetStatus: string;
      reasonFr?: string;
      resolutionCode?: string;
      resolutionSummary?: string;
    },
  ) {
    return requestJson<ControlCaseItem>(`/control-cases/${caseId}/transition`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  escalateControlCase(
    token: string,
    caseId: string,
    payload: { escalatedToEmail: string; reasonFr: string },
  ) {
    return requestJson<ControlCaseItem>(`/control-cases/${caseId}/escalate`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  processOutboxBatch(token: string, limit = 25) {
    return requestJson<{ processed: number; published: number; retried: number; deadLettered: number }>(
      '/actions/outbox/process',
      token,
      {
        method: 'POST',
        body: JSON.stringify({ limit }),
      },
    );
  },

  verifyOutcome(
    token: string,
    outcomeId: string,
    payload: {
      verifiedValue: number;
      repairVerifiedSuccessful: boolean;
      verificationNotes: string;
      evidenceLinks: Array<{ evidenceId: string; evidenceType: string; evidenceLevel?: string }>;
    },
  ) {
    return requestJson<OperationalOutcomeItem>(`/outcomes/${outcomeId}/verify`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  validateReview(token: string, reviewId: string) {
    return requestJson<PostInterventionReviewItem>(`/learning/reviews/${reviewId}/validate`, token, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  decideRuleChange(
    token: string,
    requestId: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; notesFr: string },
  ) {
    return requestJson<RuleChangeRequestItem>(`/learning/rule-changes/${requestId}/decide`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
