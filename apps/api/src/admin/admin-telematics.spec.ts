import { ConflictException, NotFoundException } from '@nestjs/common';
import { AdminTelematicsService } from './services/admin-telematics.service';
import { BindingApprovalStatus } from '@docteurflotte/contracts';

describe('AdminTelematicsService (SuperAdmin DZ Governance Unit)', () => {
  it('assignDeviceToTenant attribue un boîtier exclusivement à un tenant et rejette un conflit cross-tenant sans allowReassign', async () => {
    const client = {
      query: jest.fn(),
      release: jest.fn(),
    };
    const mockDb: any = { getPool: () => ({ connect: jest.fn().mockResolvedValue(client) }) };
    const mockGatewaySync: any = {
      discoverRemoteGatewayDevices: jest.fn().mockResolvedValue([]),
      pushDeviceToConfiguredGateways: jest.fn().mockResolvedValue({ pushedProviders: [], warnings: [] }),
      pollFlespiTelemetryIfEnabled: jest.fn().mockResolvedValue(0),
    };
    const mockStorage: any = { invalidateImeiCache: jest.fn().mockResolvedValue(undefined) };

    const service = new AdminTelematicsService(mockDb, mockGatewaySync, mockStorage);

    // 1. Cas nominal : attribution nouvelle à tenant-a
    client.query
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockResolvedValueOnce({ rows: [{ id: 'tenant-a', name: 'FARSI REDA' }] }) // tenantCheck
      .mockResolvedValueOnce({ rows: [] }) // existingRes (aucun)
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'dev-1',
            tenant_id: 'tenant-a',
            unique_id: '168L1E2026008201',
            hardware_imei: '860264050390591',
            name: 'kangoo reda',
            model: 'Sinocastel LT168L',
            status: 'ONLINE',
            assigned_by_email: 'superadmin@docteurflotte.dz',
            assigned_at: new Date(),
            attributes: {},
            created_at: new Date(),
          },
        ],
      }) // INSERT
      .mockResolvedValueOnce({ rows: [] }) // audit
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const assigned = await service.assignDeviceToTenant(
      {
        uniqueId: '168L1E2026008201',
        hardwareImei: '860264050390591',
        tenantId: 'tenant-a',
        name: 'kangoo reda',
        model: 'Sinocastel LT168L',
        syncToGateways: false,
      },
      'superadmin@docteurflotte.dz',
    );
    expect(assigned.tenantId).toBe('tenant-a');
    expect(assigned.uniqueId).toBe('168L1E2026008201');
    expect(assigned.hardwareImei).toBe('860264050390591');
    expect(mockStorage.invalidateImeiCache).toHaveBeenCalledWith('168L1E2026008201');

    // 2. Cas conflit cross-tenant sans allowReassign -> ConflictException
    client.query.mockReset();
    client.query
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockResolvedValueOnce({ rows: [{ id: 'tenant-b', name: 'Autre Société' }] }) // tenantCheck
      .mockResolvedValueOnce({
        rows: [{ id: 'dev-1', tenant_id: 'tenant-a', tenant_name: 'FARSI REDA', unique_id: '168L1E2026008201' }],
      }) // existingRes
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

    await expect(
      service.assignDeviceToTenant(
        {
          uniqueId: '168L1E2026008201',
          tenantId: 'tenant-b',
          name: 'kangoo reda',
        },
        'superadmin@docteurflotte.dz',
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('reviewBinding valide ou rejette une demande appairage tenant et invalide le cache IMEI', async () => {
    const client = {
      query: jest.fn(),
      release: jest.fn(),
    };
    const mockDb: any = { getPool: () => ({ connect: jest.fn().mockResolvedValue(client) }) };
    const mockGatewaySync: any = { pollFlespiTelemetryIfEnabled: jest.fn().mockResolvedValue(0) };
    const mockStorage: any = { invalidateImeiCache: jest.fn().mockResolvedValue(undefined) };

    const service = new AdminTelematicsService(mockDb, mockGatewaySync, mockStorage);

    client.query
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'bind-pending-1',
            tenant_id: 'tenant-a',
            tenant_name: 'FARSI REDA',
            asset_id: 'asset-1',
            asset_name: 'kangoo util',
            asset_code: '06940-312-44',
            device_id: 'dev-1',
            device_name: 'kangoo reda',
            device_unique_id: '168L1E2026008201',
            bound_at: new Date(),
            is_active: false,
            approval_status: 'PENDING_ADMIN_APPROVAL',
            created_at: new Date(),
          },
        ],
      }) // SELECT FOR UPDATE
      .mockResolvedValueOnce({ rowCount: 1 }) // UPDATE deactivate prior
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'bind-pending-1',
            is_active: true,
            approval_status: 'APPROVED',
            reviewed_by_email: 'superadmin@docteurflotte.dz',
            reviewed_at: new Date(),
          },
        ],
      }) // UPDATE approve
      .mockResolvedValueOnce({ rows: [] }) // audit
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const approved = await service.reviewBinding(
      'bind-pending-1',
      { decision: 'APPROVE' },
      'superadmin@docteurflotte.dz',
    );

    expect(approved.isActive).toBe(true);
    expect(approved.approvalStatus).toBe(BindingApprovalStatus.APPROVED);
    expect(approved.reviewedByEmail).toBe('superadmin@docteurflotte.dz');
    expect(mockStorage.invalidateImeiCache).toHaveBeenCalledWith('168L1E2026008201');
  });
});
