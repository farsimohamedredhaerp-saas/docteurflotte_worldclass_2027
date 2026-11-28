import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const request = require('supertest');
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import {
  ActivityPack,
  AssetCategory,
  DVIRInspectionType,
  DVIRItemStatus,
  MeterSource,
  MeterType,
} from '@docteurflotte/contracts';

describe('Gate 1 — Persistance PostgreSQL, Preuves Opérationnelles & Quarantaine (e2e)', () => {
  jest.setTimeout(45000);
  let app: INestApplication;
  let db: DatabaseService;

  let tenantAId: string;
  let tokenA: string;
  let assetAId: string;
  let tokenB: string;

  beforeAll(async () => {
    const ts = Date.now();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    db = app.get<DatabaseService>(DatabaseService);

    const resA = await request(app.getHttpServer())
      .post('/auth/register-tenant')
      .send({
        companyName: `Gate1 Alpha ${ts}`,
        adminEmail: `gate1.alpha.${ts}@flotte.dz`,
        adminPassword: 'PasswordGate1A!',
        adminFirstName: 'Karim',
        adminLastName: 'GateOne',
        activityPack: ActivityPack.TRANSPORT,
      });
    expect(resA.status).toBe(201);
    tenantAId = resA.body.tenant.id;
    tokenA = resA.body.accessToken;

    const resB = await request(app.getHttpServer())
      .post('/auth/register-tenant')
      .send({
        companyName: `Gate1 Beta ${ts}`,
        adminEmail: `gate1.beta.${ts}@flotte.dz`,
        adminPassword: 'PasswordGate1B!',
        adminFirstName: 'Nadia',
        adminLastName: 'GateOne',
        activityPack: ActivityPack.TRANSPORT,
      });
    expect(resB.status).toBe(201);
    tokenB = resB.body.accessToken;

    const assetRes = await request(app.getHttpServer())
      .post('/assets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Actros 3340 Gate1',
        code: `G1-${ts}`,
        category: AssetCategory.HEAVY_TRUCK,
        primaryMeterType: MeterType.ODOMETER_KM,
        initialMeterValue: 100000,
        maintenanceIntervalValue: 20000,
      });
    expect(assetRes.status).toBe(201);
    assetAId = assetRes.body.id;
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('1. DVIR critique persiste dans dvir_reports, crée un vrai work_order UUID + operational_evidence, et se déconsigne à la clôture OT', async () => {
    const submittedAt = new Date().toISOString();
    const submitRes = await request(app.getHttpServer())
      .post('/api/v1/dvir/submit')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        assetId: assetAId,
        driverId: 'drv-g1-01',
        driverName: 'Yacine Driver',
        inspectionType: DVIRInspectionType.PRE_TRIP,
        odometerKm: 100250,
        signatureDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ',
        items: [
          {
            code: 'BRAKES',
            category: 'TIRES_BRAKES',
            label: 'Circuit pneumatique freins',
            status: DVIRItemStatus.FAIL_CRITICAL,
            comment: 'Pression basse essieu avant',
          },
        ],
        submittedAt,
      });

    expect(submitRes.status).toBe(201);
    expect(submitRes.body.hasCriticalFailures).toBe(true);
    expect(submitRes.body.generatedWorkOrderId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const woId = submitRes.body.generatedWorkOrderId;

    // Vérifier persistance directe dans dvir_reports sous RLS Tenant A
    const persisted = await db.withTenantContext(tenantAId, async (client) => {
      const r = await client.query(`SELECT * FROM dvir_reports WHERE id = $1`, [submitRes.body.id]);
      return r.rows;
    });
    expect(persisted.length).toBe(1);
    expect(persisted[0].has_critical_failures).toBe(true);

    // Tenant B ne voit strictement rien dans /api/v1/dvir/reports
    const tenantBDvir = await request(app.getHttpServer())
      .get('/api/v1/dvir/reports')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(tenantBDvir.body).toEqual([]);

    // Clôturer le Work Order -> doit lever le blocage DVIR en base
    await request(app.getHttpServer())
      .post(`/work-orders/${woId}/complete`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        actualLaborHours: 2,
        partsCost: 12000,
        downtimeHours: 2,
        completionNotes: 'Remplacement valve 4 voies certifié.',
      })
      .expect(201);

    const statusAfter = await request(app.getHttpServer())
      .get(`/api/v1/dvir/status/${assetAId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(statusAfter.body.isBlockedByDvir).toBe(false);
    expect(statusAfter.body.latestReport.resolvedByWorkOrderId).toBe(woId);
  });

  it('2. Relevé compteur contradictoire (rollback) enregistre une preuve CONTRADICTORY et vérification explicite vers VERIFIED', async () => {
    await request(app.getHttpServer())
      .post(`/assets/${assetAId}/readings`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        meterType: MeterType.ODOMETER_KM,
        value: 92000,
        source: MeterSource.MANUAL,
      })
      .expect(201);

    const evRes = await request(app.getHttpServer())
      .get(`/api/v1/evidence?assetId=${assetAId}&status=CONTRADICTORY`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(evRes.body.length).toBeGreaterThanOrEqual(1);
    const rollbackEv = evRes.body[0];
    expect(rollbackEv.validationStatus).toBe('CONTRADICTORY');
    expect(rollbackEv.qualityStatus).toBe('UNRELIABLE');

    // Vérification explicite d'une preuve DVIR vers VERIFIED
    const dvirEvRes = await request(app.getHttpServer())
      .get(`/api/v1/evidence?assetId=${assetAId}&status=VALIDATED`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(dvirEvRes.body.length).toBeGreaterThanOrEqual(1);

    const verifyRes = await request(app.getHttpServer())
      .post(`/api/v1/evidence/${dvirEvRes.body[0].id}/verify`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ notes: 'Contre-expertise atelier validée.' })
      .expect(201);
    expect(verifyRes.body.validationStatus).toBe('VERIFIED');
    expect(verifyRes.body.reviewedByEmail).toContain('@flotte.dz');
  });

  it('3. Quarantaine Flespi & Isolation Tenant sur CUSUM Legal Clerk', async () => {
    const unknownImei = `869999${String(Date.now()).slice(-9)}`;
    const prevFlespiToken = process.env.FLESPI_WEBHOOK_TOKEN;
    const testWebhookToken = `e2e-flespi-token-${Date.now()}`;
    process.env.FLESPI_WEBHOOK_TOKEN = testWebhookToken;

    try {
      // Un webhook non signé doit être rejeté (401)
      await request(app.getHttpServer())
        .post('/api/v1/ingest/webhooks/flespi')
        .send([{ ident: unknownImei, 'position.latitude': 36.75, 'position.longitude': 3.05 }])
        .expect(401);

      // Un webhook authentifié avec boîtier inconnu doit placer la trame en quarantaine
      await request(app.getHttpServer())
        .post('/api/v1/ingest/webhooks/flespi')
        .set('x-flespi-token', testWebhookToken)
        .send([{ ident: unknownImei, 'position.latitude': 36.75, 'position.longitude': 3.05 }])
        .expect(201);
    } finally {
      if (prevFlespiToken !== undefined) {
        process.env.FLESPI_WEBHOOK_TOKEN = prevFlespiToken;
      } else {
        delete process.env.FLESPI_WEBHOOK_TOKEN;
      }
    }

    const quarantined = await db.withSystemContext(async (client) => {
      const r = await client.query(
        `SELECT * FROM telemetry_quarantine WHERE external_device_id = $1`,
        [unknownImei],
      );
      return r.rows;
    });
    expect(quarantined.length).toBe(1);
    expect(quarantined[0].quarantine_reason).toBe('UNBOUND_OR_UNKNOWN_DEVICE');

    // Audit CUSUM sous Tenant A
    const cusumRes = await request(app.getHttpServer())
      .post('/api/v1/fleet-intelligence/fuel-theft/evaluate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        vehicleId: assetAId,
        vehiclePlate: '16-G1-TEST',
        location: {
          latitude: 34.67,
          longitude: 3.25,
          wilayaCode: 17,
          wilayaName: 'Djelfa',
          roadName: 'RN1',
          roadGradePercent: 0.4,
        },
        telemetry: { speedKmh: 0, engineRpm: 0, ignitionOn: false, durationStationarySeconds: 1800 },
        fuelReading: { tankCapacityLiters: 400, rawLevelsLiters: [320, 280] },
        context: { nearestNaftalStationKm: 20, hasLegitimateFuelReceipt: false },
      })
      .expect(200);

    expect(cusumRes.body.reportId).toBeDefined();

    const reportsB = await request(app.getHttpServer())
      .get('/api/v1/fleet-intelligence/fuel-theft/reports')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(reportsB.body.some((r: any) => r.reportId === cusumRes.body.reportId)).toBe(false);
  });
});
