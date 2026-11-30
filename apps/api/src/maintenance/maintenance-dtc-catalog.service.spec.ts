import { DatabaseService } from '../database/database.service';
import { MaintenanceDtcCatalogService } from './maintenance-dtc-catalog.service';

describe('MaintenanceDtcCatalogService (GET /maintenance/dtc-diagnosis)', () => {
  it('traduit P0087 et rattache les pi?ces compatibles depuis parts_inventory', async () => {
    const query = jest.fn(async () => ({
      rows: [
        {
          part_number: 'FLT-GO-7701',
          designation: 'Filtre ? carburant gazole OEM',
          category: 'FILTRATION',
          total_quantity_in_stock: 8,
          average_weighted_cost_dzd: 4200,
        },
      ],
    }));

    const db = {
      withTenantContext: jest.fn(async (_t: string, fn: (c: { query: jest.Mock }) => unknown) =>
        fn({ query }),
      ),
    } as unknown as DatabaseService;

    const svc = new MaintenanceDtcCatalogService(db);
    const res = await svc.diagnoseCodes('tenant-1', ['P0087']);

    expect(res).toHaveLength(1);
    expect(res[0].severity).toBe('CRITICAL_IMMOBILIZATION');
    expect(res[0].matchedParts).toHaveLength(1);
    expect(res[0].matchedParts[0].quantityInStock).toBe(8);
    expect(res[0].matchedParts[0].unitCostDzd).toBe(4200);
  });
});
