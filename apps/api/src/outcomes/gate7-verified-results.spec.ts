import { BadRequestException } from '@nestjs/common';
import { OutcomesService } from './outcomes.service';
import { WorkOrdersService } from '../work-orders/work-orders.service';
import { TcoAggregationService } from '../tco-profitability/services/tco-aggregation.service';
import { WorkOrderStatus } from '@docteurflotte/contracts';

const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
const ASSET_UUID = '22222222-2222-4222-8222-222222222222';
const USER_UUID = '33333333-3333-4333-8333-333333333333';
const OUTCOME_UUID = '44444444-4444-4444-8444-444444444444';
const WO_UUID = '55555555-5555-4555-8555-555555555555';

function buildOutcomeRow(status: string, overrides: Record<string, any> = {}) {
  const now = '2026-11-29T12:00:00.000Z';
  return {
    id: OUTCOME_UUID,
    outcome_code: 'RES-20261129-ABC123',
    tenant_id: TENANT_UUID,
    outcome_category: 'REPAIR_EFFECTIVENESS',
    status,
    asset_id: ASSET_UUID,
    action_id: null,
    decision_id: null,
    work_order_id: WO_UUID,
    control_case_id: null,
    expected_value: 95,
    expected_unit: 'VHI_SCORE',
    expected_is_estimate: true,
    expected_assumptions: {},
    reported_value: null,
    reported_by_email: null,
    reported_at: null,
    reported_notes: null,
    measured_value: null,
    measured_source: null,
    measured_at: null,
    measured_metrics: {},
    verified_value: null,
    verified_by_email: null,
    verified_at: null,
    verification_notes: null,
    repair_verified_successful: null,
    variance_vs_expected: null,
    summary_fr: 'Vérification réparation freinage',
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe('Gate 7 — Verified Results, Persistent VHI & Transparent TCO', () => {
  it('distingue EXPECTED -> REPORTED -> MEASURED -> VERIFIED et refuse VERIFIED sans preuve', async () => {
    const mockClient = {
      query: jest
        .fn()
        // 1. recordExpectedOutcome
        .mockResolvedValueOnce({ rows: [buildOutcomeRow('EXPECTED')] })
        // 2. verifyOutcome avec preuve -> UPDATE operational_outcomes + INSERT outcome_evidence_links + UPDATE asset_vhi_history
        .mockResolvedValueOnce({
          rows: [
            buildOutcomeRow('VERIFIED', {
              verified_value: 94,
              repair_verified_successful: true,
              variance_vs_expected: -1,
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new OutcomesService(mockDb as any);

    const expected = await svc.recordExpectedOutcome(TENANT_UUID, {
      outcomeCategory: 'REPAIR_EFFECTIVENESS',
      assetId: ASSET_UUID,
      workOrderId: WO_UUID,
      expectedValue: 95,
      expectedUnit: 'VHI_SCORE',
      summaryFr: 'Récupération VHI attendue après réparation freinage',
    });
    expect(expected.status).toBe('EXPECTED');
    expect(expected.expectedIsEstimate).toBe(true);

    // Vérification sans preuve -> BadRequestException
    await expect(
      svc.verifyOutcome(
        TENANT_UUID,
        OUTCOME_UUID,
        {
          verifiedValue: 94,
          repairVerifiedSuccessful: true,
          verificationNotes: 'Contrôle banc freinage validé.',
          evidenceLinks: [],
        },
        { userId: USER_UUID },
      ),
    ).rejects.toThrow(BadRequestException);

    // Vérification avec preuve -> VERIFIED + synchronisation asset_vhi_history
    const verified = await svc.verifyOutcome(
      TENANT_UUID,
      OUTCOME_UUID,
      {
        verifiedValue: 94,
        repairVerifiedSuccessful: true,
        verificationNotes: 'Contrôle banc freinage ENACTA conforme post-réparation.',
        evidenceLinks: [{ evidenceId: 'ev-banc-1', evidenceType: 'CERTIFICAT_BANC', evidenceLevel: 'P3' }],
      },
      { userId: USER_UUID, email: 'qualite@nexttransit.dz' },
    );

    expect(verified.status).toBe('VERIFIED');
    expect(verified.repairVerifiedSuccessful).toBe(true);
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE asset_vhi_history'),
      expect.arrayContaining(['VERIFIED', USER_UUID, TENANT_UUID, OUTCOME_UUID]),
    );
  });

  it('WorkOrdersService.completeWorkOrder persiste le VHI en PENDING_VERIFICATION et ne certifie pas la réparation sans preuve', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: WO_UUID,
              tenant_id: TENANT_UUID,
              asset_id: ASSET_UUID,
              asset_name: 'Scania R450',
              asset_code: 'PL-16-001',
              title: 'Révision freinage',
              status: WorkOrderStatus.SCHEDULED,
              priority: 'HIGH',
              maintenance_interval_value: 10000,
              current_meter_value: 150000,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ economic_rates: { hourlyLaborRate: 2000 } }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: WO_UUID,
              tenant_id: TENANT_UUID,
              asset_id: ASSET_UUID,
              title: 'Révision freinage',
              status: WorkOrderStatus.COMPLETED,
              priority: 'HIGH',
              actual_labor_hours: 3,
              parts_cost: 15000,
              total_cost: 21000,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ],
        })
        .mockResolvedValue({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockOutcomes = { recordVhiRecalculation: jest.fn().mockResolvedValue(null) };

    const woSvc = new WorkOrdersService(mockDb as any, undefined, undefined, mockOutcomes as any);
    const completed = await woSvc.completeWorkOrder(TENANT_UUID, WO_UUID, {
      actualLaborHours: 3,
      partsCost: 15000,
      completionNotes: 'Plaquettes remplacées',
    });

    expect(completed.mathematicalResetCertified).toBe(false);
    expect(mockOutcomes.recordVhiRecalculation).toHaveBeenCalledWith(
      TENANT_UUID,
      expect.objectContaining({
        assetId: ASSET_UUID,
        workOrderId: WO_UUID,
        recalculatedVhi: 95,
      }),
      mockClient,
    );
  });

  it('TcoAggregationService n invente plus 1200 km, utilise la MO réelle et étiquette explicitement les estimations', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ id: ASSET_UUID, code: 'PL-16-001', name: 'Scania', category: 'POIDS_LOURD', telemetry_tier: 'MODE_2', status: 'OPERATIONAL', tenant_id: TENANT_UUID }] })
        .mockResolvedValueOnce({ rows: [{ delta_km: '0' }] }) // 0 relevé -> doit rester 0 (pas 1200!)
        .mockResolvedValueOnce({ rows: [{ total_hours: '50', fuel_liters: '400' }] })
        .mockResolvedValueOnce({ rows: [{ total_cost: '11600', total_liters: '400' }] })
        .mockResolvedValueOnce({ rows: [{ total_parts_cost: '30000' }] })
        .mockResolvedValueOnce({ rows: [{ count: 2, total_labor_cost: '18500' }] }) // MO réelle 18500 (pas 2*12500!)
        .mockResolvedValueOnce({ rows: [{ total_fines: '0' }] })
        .mockResolvedValueOnce({ rows: [{ total_deductible: '0' }] })
        .mockResolvedValueOnce({ rows: [{ total_rental: '100000' }] })
        .mockResolvedValueOnce({ rows: [{ count: 2 }] })
        .mockResolvedValueOnce({ rows: [{ monthly_fixed_budget_dzd: '200000' }] }),
    };

    const tco = new TcoAggregationService(db as any);
    const summary = await tco.getAssetDirectCostsSummary(TENANT_UUID, ASSET_UUID, 2026, 11);

    expect(summary.distanceKmRun).toBe(0);
    expect(summary.maintenanceLaborCostDzd).toBe(18500);
    expect(summary.valueBasisByField.maintenanceLaborCostDzd).toBe('ACTUAL');
    expect(summary.valueBasisByField.internalMissionRevenueDzd).toBe('ESTIMATE');
    expect(summary.estimationDisclosure.containsEstimates).toBe(true);
    expect(summary.estimationDisclosure.estimatedFields).toContain('internalMissionRevenueDzd');
  });
});
