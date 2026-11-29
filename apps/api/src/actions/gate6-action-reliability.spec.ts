import { BadRequestException } from '@nestjs/common';
import { ActionLifecycleService } from './action-lifecycle.service';
import { TransactionalOutboxService } from './transactional-outbox.service';
import { WorkOrdersService } from '../work-orders/work-orders.service';
import { CopilotService } from '../copilot/copilot.service';
import { WorkOrderStatus } from '@docteurflotte/contracts';

const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
const ASSET_UUID = '22222222-2222-4222-8222-222222222222';
const USER_UUID = '33333333-3333-4333-8333-333333333333';
const ACTION_UUID = '44444444-4444-4444-8444-444444444444';
const WO_UUID = '55555555-5555-4555-8555-555555555555';
const OUTBOX_UUID = '66666666-6666-4666-8666-666666666666';

function buildActionRow(status: string, overrides: Record<string, any> = {}) {
  const now = '2026-11-29T12:00:00.000Z';
  return {
    id: ACTION_UUID,
    action_code: 'ACT-20261129-ABCDEF',
    tenant_id: TENANT_UUID,
    action_type: 'WORK_ORDER_DISPATCH',
    title_fr: 'Remplacement plaquettes',
    description_fr: 'Action atelier',
    status,
    asset_id: ASSET_UUID,
    control_case_id: null,
    decision_id: null,
    work_order_id: WO_UUID,
    requested_by_user_id: USER_UUID,
    requested_by_email: 'ops@nexttransit.dz',
    authorized_by_user_id: null,
    authorized_by_email: null,
    executed_by_user_id: null,
    executed_by_email: null,
    execution_evidence_refs: [],
    verified_by_user_id: null,
    verified_by_email: null,
    verification_evidence_refs: [],
    failure_reason: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe('Gate 6 — Action Reliability & Transactional Outbox', () => {
  it('impose les transitions explicites et refuse EXECUTED / VERIFIED sans preuve', async () => {
    const mockClient = {
      query: jest
        .fn()
        // 1. REQUESTED -> EXECUTED (interdit)
        .mockResolvedValueOnce({ rows: [buildActionRow('REQUESTED')] })
        // 2. IN_PROGRESS -> EXECUTED sans preuve (refusé)
        .mockResolvedValueOnce({ rows: [buildActionRow('IN_PROGRESS')] })
        // 3. EXECUTED -> VERIFIED sans preuve (refusé)
        .mockResolvedValueOnce({ rows: [buildActionRow('EXECUTED')] })
        // 4. EXECUTED -> VERIFIED avec preuve (accepté)
        .mockResolvedValueOnce({ rows: [buildActionRow('EXECUTED')] })
        .mockResolvedValueOnce({
          rows: [
            buildActionRow('VERIFIED', {
              verification_evidence_refs: [{ evidenceId: 'ev-verif-1', type: 'CONTROLE_QUALITE' }],
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [] }), // INSERT action_state_history
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockOutbox = { publishInTransaction: jest.fn().mockResolvedValue({ id: OUTBOX_UUID, deduplicated: false }) };

    const svc = new ActionLifecycleService(mockDb as any, mockOutbox as any);

    await expect(
      svc.transitionAction(TENANT_UUID, ACTION_UUID, { targetStatus: 'EXECUTED' }, { userId: USER_UUID }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.transitionAction(
        TENANT_UUID,
        ACTION_UUID,
        { targetStatus: 'EXECUTED', evidenceRefs: [] },
        { userId: USER_UUID },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.transitionAction(
        TENANT_UUID,
        ACTION_UUID,
        { targetStatus: 'VERIFIED', evidenceRefs: [] },
        { userId: USER_UUID },
      ),
    ).rejects.toThrow(BadRequestException);

    const verified = await svc.transitionAction(
      TENANT_UUID,
      ACTION_UUID,
      {
        targetStatus: 'VERIFIED',
        evidenceRefs: [{ evidenceId: 'ev-verif-1', type: 'CONTROLE_QUALITE' }],
        noteFr: 'Réparation contrôlée au banc.',
      },
      { userId: USER_UUID, email: 'qualite@nexttransit.dz' },
    );

    expect(verified.status).toBe('VERIFIED');
    expect(mockOutbox.publishInTransaction).toHaveBeenCalledWith(
      mockClient,
      expect.objectContaining({
        tenantId: TENANT_UUID,
        eventType: 'ACTION_VERIFIED',
      }),
    );
  });

  it('TransactionalOutboxService gère publication + NotificationService, retry backoff et bascule DLQ', async () => {
    const mockClient = {
      query: jest
        .fn()
        // Claim 3 events
        .mockResolvedValueOnce({
          rows: [
            {
              id: '66666666-6666-4666-8666-666666666661',
              event_type: 'ACTION_AUTHORIZED',
              payload: { notifyRecipients: ['chef@nexttransit.dz'], subject: 'Test', body: 'OK' },
              attempts: 0,
              max_attempts: 3,
            },
            {
              id: '66666666-6666-4666-8666-666666666662',
              event_type: 'TRANSIENT_FAIL',
              payload: {},
              attempts: 0,
              max_attempts: 3,
            },
            {
              id: '66666666-6666-4666-8666-666666666663',
              event_type: 'FINAL_FAIL',
              payload: {},
              attempts: 2,
              max_attempts: 3,
            },
          ],
        })
        .mockResolvedValue({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockNotif = { dispatchMany: jest.fn().mockResolvedValue([]) };
    const outbox = new TransactionalOutboxService(mockDb as any, mockNotif as any);

    const res = await outbox.processPendingBatch(TENANT_UUID, {
      handler: async (evt) => {
        if (evt.eventType === 'TRANSIENT_FAIL' || evt.eventType === 'FINAL_FAIL') {
          throw new Error('Passerelle indisponible');
        }
      },
    });

    expect(res).toEqual({
      processed: 3,
      published: 1,
      retried: 1,
      deadLettered: 1,
    });
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO outbox_dead_letter_queue'),
      expect.arrayContaining([TENANT_UUID, '66666666-6666-4666-8666-666666666663', 'FINAL_FAIL']),
    );
  });

  it('WorkOrdersService.completeWorkOrder ne marque JAMAIS toutes les recommandations d un actif comme EXECUTED', async () => {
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
              title: 'Vidange préventive',
              status: WorkOrderStatus.SCHEDULED,
              priority: 'HIGH',
              maintenance_interval_value: 10000,
              current_meter_value: 150000,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ],
        }) // SELECT wo
        .mockResolvedValueOnce({ rows: [{ economic_rates: { hourlyLaborRate: 2000 } }] }) // tenant_settings
        .mockResolvedValueOnce({
          rows: [
            {
              id: WO_UUID,
              tenant_id: TENANT_UUID,
              asset_id: ASSET_UUID,
              title: 'Vidange préventive',
              status: WorkOrderStatus.COMPLETED,
              priority: 'HIGH',
              actual_labor_hours: 3,
              parts_cost: 12000,
              total_cost: 18000,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ],
        }) // UPDATE work_orders
        .mockResolvedValue({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockOutbox = { publishInTransaction: jest.fn().mockResolvedValue({ id: OUTBOX_UUID, deduplicated: false }) };

    const woService = new WorkOrdersService(mockDb as any, undefined, mockOutbox as any);
    await woService.completeWorkOrder(
      TENANT_UUID,
      WO_UUID,
      { actualLaborHours: 3, partsCost: 12000, completionNotes: 'Vidange complète avec filtre OEM.' },
      { userId: USER_UUID, email: 'atelier@nexttransit.dz' },
    );

    const executedSqls = mockClient.query.mock.calls.map((c) => String(c[0]));
    expect(executedSqls.some((s) => s.includes('UPDATE decision_recommendations'))).toBe(false);
    expect(executedSqls.some((s) => s.includes('UPDATE operational_actions') && s.includes('work_order_id ='))).toBe(true);
    expect(mockOutbox.publishInTransaction).toHaveBeenCalledWith(
      mockClient,
      expect.objectContaining({ eventType: 'WORK_ORDER_COMPLETED', aggregateId: WO_UUID }),
    );
  });

  it('CopilotService.executeAction refuse de simuler un faux OT sans orchestrateur', async () => {
    const copilot = new CopilotService({} as any);
    await expect(
      copilot.executeAction('act-1', 'Test', TENANT_UUID, 'ops@nexttransit.dz'),
    ).rejects.toThrow(BadRequestException);
  });
});
