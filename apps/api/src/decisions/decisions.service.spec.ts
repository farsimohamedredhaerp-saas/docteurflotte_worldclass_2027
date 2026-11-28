import { Test, TestingModule } from '@nestjs/testing';
import {
  DecisionsService,
  EvidenceLevel,
  CoerciveActionType,
  CoerciveActionForbiddenException,
} from './decisions.service';
import { DatabaseService } from '../database/database.service';
import {
  AssetCategory,
  DecisionStatus,
  DecisionUrgency,
  MeterType,
  WorkOrderPriority,
  WorkOrderStatus,
} from '@docteurflotte/contracts';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('DecisionsService (Unit & Invariants)', () => {
  let service: DecisionsService;
  let mockDatabaseService: { withTenantContext: jest.Mock };
  let mockClient: { query: jest.Mock };

  beforeEach(async () => {
    mockClient = {
      query: jest.fn(),
    };

    mockDatabaseService = {
      withTenantContext: jest.fn(async (_tenantId, cb) => cb(mockClient)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DecisionsService,
        {
          provide: DatabaseService,
          useValue: mockDatabaseService,
        },
      ],
    }).compile();

    service = module.get<DecisionsService>(DecisionsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // 1. ÉVALUATION DÉCISIONNELLE MULTI-ACTIFS & IDEMPOTENCE
  // =========================================================================
  describe('evaluateTenantDecisions', () => {
    it('détecte le dépassement et persiste une proposition d arbitrage avec vérification stricte du SQL et des paramètres', async () => {
      // 1. SELECT tenant_settings
      mockClient.query.mockResolvedValueOnce({
        rows: [{ economic_rates: { hourlyLaborRate: 2000, inactionRiskMultiplier: 4 }, currency: 'DZD' }],
      });
      // 2. SELECT assets -> Actif ayant dépassé de 1 200 km
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'asset-1',
            tenant_id: 'tenant-1',
            name: 'Scania R450',
            code: 'PL-16-001-DZ',
            category: AssetCategory.HEAVY_TRUCK,
            current_meter_value: 151200,
            next_maintenance_meter_value: 150000,
            maintenance_interval_value: 10000,
            primary_meter_type: MeterType.ODOMETER_KM,
            data_origin: 'TELEMETRY',
          },
        ],
      });
      // 3. SELECT existing recommendation -> aucune
      mockClient.query.mockResolvedValueOnce({ rows: [] });
      // 4. INSERT INTO decision_recommendations
      mockClient.query.mockResolvedValueOnce({ rows: [] });
      // 5. listDecisions (SELECT d.*)
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-1',
            tenant_id: 'tenant-1',
            asset_id: 'asset-1',
            rule_id: 'RULE-DEC-001',
            rule_version: '1.2',
            urgency: DecisionUrgency.CRITICAL,
            title: 'Échéance critique dépassée',
            description: 'Seuil franchi',
            estimated_action_cost: 53000,
            cost_inaction_risk: 332000,
            net_expected_savings: 279000,
            confidence_score: 98,
            explanation_dossier: {},
            status: DecisionStatus.PENDING,
            created_at: new Date().toISOString(),
            asset_name: 'Scania R450',
            asset_code: 'PL-16-001-DZ',
            asset_category: AssetCategory.HEAVY_TRUCK,
          },
        ],
      });

      const res = await service.evaluateTenantDecisions('tenant-1');

      // Vérification des requêtes SQL et paramètres
      expect(mockDatabaseService.withTenantContext).toHaveBeenCalledWith('tenant-1', expect.any(Function));
      expect(mockClient.query).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('SELECT economic_rates, currency FROM tenant_settings WHERE tenant_id = $1'),
        ['tenant-1'],
      );
      expect(mockClient.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('SELECT * FROM assets WHERE tenant_id = $1'),
        ['tenant-1'],
      );
      expect(mockClient.query).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('SELECT id FROM decision_recommendations'),
        ['tenant-1', 'asset-1', 'RULE-DEC-001', DecisionStatus.PENDING],
      );
      expect(mockClient.query).toHaveBeenNthCalledWith(
        4,
        expect.stringContaining('INSERT INTO decision_recommendations'),
        expect.arrayContaining(['tenant-1', 'asset-1', 'RULE-DEC-001', DecisionUrgency.CRITICAL]),
      );

      // Assertions métier relationnelles
      expect(res.length).toBe(1);
      expect(res[0].ruleId).toBe('RULE-DEC-001');
      expect(res[0].estimatedActionCost).toBe(53000);
      expect(res[0].costInactionRisk).toBe(332000);
      expect(res[0].costInactionRisk).toBeGreaterThan(res[0].estimatedActionCost);
      // Assertion relationnelle sans magic number
      expect(res[0].netExpectedSavings).toBe(res[0].costInactionRisk - res[0].estimatedActionCost);
    });

    it('gère une flotte mixte multi-actifs (conforme, en dépassement, et déjà arbitré en PENDING)', async () => {
      // 1. Settings
      mockClient.query.mockResolvedValueOnce({
        rows: [{ economic_rates: { hourlyLaborRate: 2000, inactionRiskMultiplier: 4 } }],
      });
      // 2. Trois actifs : 1 en dépassement nouveau, 1 conforme, 1 en dépassement avec PENDING existant
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'asset-overdue-new',
            tenant_id: 'tenant-1',
            name: 'Scania R450',
            code: 'PL-16-001-DZ',
            category: AssetCategory.HEAVY_TRUCK,
            current_meter_value: 152000,
            next_maintenance_meter_value: 150000,
            maintenance_interval_value: 10000,
            primary_meter_type: MeterType.ODOMETER_KM,
          },
          {
            id: 'asset-compliant',
            tenant_id: 'tenant-1',
            name: 'Volvo FH16',
            code: 'PL-16-002-DZ',
            category: AssetCategory.HEAVY_TRUCK,
            current_meter_value: 142000,
            next_maintenance_meter_value: 150000,
            maintenance_interval_value: 10000,
            primary_meter_type: MeterType.ODOMETER_KM,
          },
          {
            id: 'asset-overdue-existing',
            tenant_id: 'tenant-1',
            name: 'Renault K440',
            code: 'PL-16-003-DZ',
            category: AssetCategory.HEAVY_TRUCK,
            current_meter_value: 155000,
            next_maintenance_meter_value: 150000,
            maintenance_interval_value: 10000,
            primary_meter_type: MeterType.ODOMETER_KM,
          },
        ],
      });
      // 3. Pour asset-overdue-new : pas de recommendation existante
      mockClient.query.mockResolvedValueOnce({ rows: [] });
      // 4. INSERT pour asset-overdue-new
      mockClient.query.mockResolvedValueOnce({ rows: [] });
      // 5. Pour asset-overdue-existing : recommendation PENDING déjà existante en base
      mockClient.query.mockResolvedValueOnce({ rows: [{ id: 'dec-already-pending' }] });
      // 6. SELECT final des décisions PENDING
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-new',
            tenant_id: 'tenant-1',
            asset_id: 'asset-overdue-new',
            rule_id: 'RULE-DEC-001',
            rule_version: '1.2',
            urgency: DecisionUrgency.CRITICAL,
            title: 'Échéance dépassée',
            description: 'Révision requise',
            estimated_action_cost: 50000,
            cost_inaction_risk: 300000,
            net_expected_savings: 250000,
            confidence_score: 95,
            status: DecisionStatus.PENDING,
            created_at: new Date().toISOString(),
            asset_name: 'Scania R450',
            asset_code: 'PL-16-001-DZ',
            asset_category: AssetCategory.HEAVY_TRUCK,
          },
          {
            id: 'dec-already-pending',
            tenant_id: 'tenant-1',
            asset_id: 'asset-overdue-existing',
            rule_id: 'RULE-DEC-001',
            rule_version: '1.2',
            urgency: DecisionUrgency.CRITICAL,
            title: 'Échéance dépassée',
            description: 'Révision requise',
            estimated_action_cost: 50000,
            cost_inaction_risk: 300000,
            net_expected_savings: 250000,
            confidence_score: 95,
            status: DecisionStatus.PENDING,
            created_at: new Date().toISOString(),
            asset_name: 'Renault K440',
            asset_code: 'PL-16-003-DZ',
            asset_category: AssetCategory.HEAVY_TRUCK,
          },
        ],
      });

      const res = await service.evaluateTenantDecisions('tenant-1');

      // Un seul INSERT doit avoir été exécuté (pour asset-overdue-new)
      const insertCalls = mockClient.query.mock.calls.filter((c: any[]) =>
        typeof c[0] === 'string' && c[0].includes('INSERT INTO decision_recommendations'),
      );
      expect(insertCalls.length).toBe(1);
      expect(insertCalls[0][1][1]).toBe('asset-overdue-new');

      expect(res.length).toBe(2);
    });

    it('retourne un tableau vide sans émettre de requête d insertion si le parc est vide', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [{ economic_rates: {} }] });
      mockClient.query.mockResolvedValueOnce({ rows: [] }); // Aucun actif
      mockClient.query.mockResolvedValueOnce({ rows: [] }); // SELECT final

      const res = await service.evaluateTenantDecisions('tenant-1');

      expect(res).toEqual([]);
      const insertCalls = mockClient.query.mock.calls.filter((c: any[]) =>
        typeof c[0] === 'string' && c[0].includes('INSERT INTO decision_recommendations'),
      );
      expect(insertCalls.length).toBe(0);
    });
  });

  // =========================================================================
  // 2. APPROBATION DE DÉCISION (ARBITRAGE VERS ORDRE DE TRAVAIL)
  // =========================================================================
  describe('approveDecision', () => {
    it('valide l arbitrage, persiste l ordre de travail avec assignedTo et scelle l événement audit SHA-256', async () => {
      // 1. SELECT decision
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-1',
            tenant_id: 'tenant-1',
            asset_id: 'asset-1',
            status: DecisionStatus.PENDING,
            estimated_action_cost: 50000,
            cost_inaction_risk: 300000,
            net_expected_savings: 250000,
            urgency: DecisionUrgency.CRITICAL,
            title: 'Révision critique Scania',
            rule_id: 'RULE-DEC-001',
            asset_name: 'Scania R450',
            asset_code: 'PL-16-001-DZ',
            asset_category: AssetCategory.HEAVY_TRUCK,
            current_meter_value: 151200,
          },
        ],
      });
      // 2. INSERT INTO work_orders
      mockClient.query.mockResolvedValueOnce({ rows: [{ id: 'wo-generated-1' }] });
      // 3. UPDATE decision_recommendations
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-1',
            tenant_id: 'tenant-1',
            asset_id: 'asset-1',
            status: DecisionStatus.APPROVED,
            resolved_work_order_id: 'wo-generated-1',
            estimated_action_cost: 50000,
            cost_inaction_risk: 300000,
            net_expected_savings: 250000,
            confidence_score: 98,
            created_at: new Date().toISOString(),
          },
        ],
      });
      // 4. INSERT INTO business_event
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const res = await service.approveDecision('tenant-1', 'dec-1', {
        assignedTo: 'Atelier Alger',
        notes: 'Intervention prioritaire convoi sud',
      });

      // Vérification que assignedTo et le montant budgété atterrissent dans l'INSERT work_orders
      expect(mockClient.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('INSERT INTO work_orders'),
        [
          'tenant-1',
          'asset-1',
          'OT Arbitré : Révision critique Scania',
          expect.stringContaining('Notes : Intervention prioritaire convoi sud'),
          WorkOrderPriority.CRITICAL,
          WorkOrderStatus.SCHEDULED,
          151200,
          50000,
          'Atelier Alger', // Vérification explicite de assignedTo
        ],
      );

      // Vérification que le statut passe à APPROVED
      expect(mockClient.query).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('UPDATE decision_recommendations'),
        [DecisionStatus.APPROVED, 'wo-generated-1', 'dec-1', 'tenant-1'],
      );

      // Vérification de l'insertion dans l'immutable ledger business_event
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO business_event'),
        expect.arrayContaining(['tenant-1', 'EVT-DEC-dec-1', 'MAINTENANCE_DECISION_APPROVED']),
      );

      expect(res.workOrderId).toBe('wo-generated-1');
      expect(res.decision.status).toBe(DecisionStatus.APPROVED);
    });

    it('utilise le budget personnalisé et le fallback assignedTo par défaut si omis', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-2',
            tenant_id: 'tenant-1',
            asset_id: 'asset-2',
            status: DecisionStatus.PENDING,
            estimated_action_cost: 45000,
            cost_inaction_risk: 200000,
            net_expected_savings: 155000,
            urgency: DecisionUrgency.WARNING,
            title: 'Contrôle freinage',
            rule_id: 'RULE-DEC-002',
            current_meter_value: 80000,
          },
        ],
      });
      mockClient.query.mockResolvedValueOnce({ rows: [{ id: 'wo-2' }] });
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: 'dec-2', status: DecisionStatus.APPROVED, resolved_work_order_id: 'wo-2' }],
      });
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await service.approveDecision('tenant-1', 'dec-2', {
        customBudget: 42000, // Budget négocié inférieur à l'estimation
      });

      // Le montant doit être le budget négocié et l'atelier par défaut 'Atelier Central'
      expect(mockClient.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('INSERT INTO work_orders'),
        expect.arrayContaining([42000, 'Atelier Central']),
      );
    });

    it('lève une NotFoundException si la décision est introuvable', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await expect(service.approveDecision('tenant-1', 'dec-unknown')).rejects.toThrow(NotFoundException);
    });

    it('lève une BadRequestException si la décision a déjà été approuvée ou rejetée', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-1',
            tenant_id: 'tenant-1',
            status: DecisionStatus.APPROVED, // Déjà traitée
          },
        ],
      });

      await expect(service.approveDecision('tenant-1', 'dec-1')).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // 3. REJET / DISMISSAL DE DÉCISION
  // =========================================================================
  describe('dismissDecision', () => {
    it('enregistre le rejet motivé avec mise à jour du dossier explicatif', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-1',
            tenant_id: 'tenant-1',
            asset_id: 'asset-1',
            explanation_dossier: { inputMetrics: { deltaKm: 1200 } },
          },
        ],
      });
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-1',
            tenant_id: 'tenant-1',
            status: DecisionStatus.DISMISSED,
            explanation_dossier: {
              inputMetrics: { deltaKm: 1200 },
              dismissalReason: 'Véhicule en cours de désarmement pour vente aux enchères',
            },
          },
        ],
      });

      const res = await service.dismissDecision('tenant-1', 'dec-1', {
        reason: 'Véhicule en cours de désarmement pour vente aux enchères',
      });

      expect(mockClient.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('UPDATE decision_recommendations'),
        [
          DecisionStatus.DISMISSED,
          expect.stringContaining('Véhicule en cours de désarmement'),
          'dec-1',
          'tenant-1',
        ],
      );
      expect(res.status).toBe(DecisionStatus.DISMISSED);
    });

    it('lève une NotFoundException si la décision à rejeter n existe pas', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        service.dismissDecision('tenant-1', 'dec-nonexistent', { reason: 'Test' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // =========================================================================
  // 4. RAPPORT DE VARIANCE BUDGÉTAIRE
  // =========================================================================
  describe('getBudgetVarianceReport', () => {
    it('calcule correctement les dépassements budgétaires (isOverBudget = true)', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [{ currency: 'DZD' }] });
      mockClient.query.mockResolvedValueOnce({
        rows: [{ total_budget: 500000, allocated_category: 'Poids Lourds' }],
      });
      mockClient.query.mockResolvedValueOnce({
        rows: [{ total_actual: 620000, category: 'Poids Lourds' }],
      });

      const report = await service.getBudgetVarianceReport('tenant-1', 2026);

      expect(mockClient.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('FROM maintenance_budgets'),
        ['tenant-1', 2026],
      );
      expect(mockClient.query).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('FROM work_orders w'),
        ['tenant-1', 2026],
      );

      expect(report.totalBudget).toBe(500000);
      expect(report.totalActual).toBe(620000);
      expect(report.varianceAmount).toBe(report.totalActual - report.totalBudget); // 120 000 DZD
      expect(report.variancePercentage).toBe(24); // +24%
      expect(report.isOverBudget).toBe(true);
    });

    it('gère correctement les situations de sous-budget / économies (varianceAmount < 0)', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [{ currency: 'DZD' }] });
      mockClient.query.mockResolvedValueOnce({
        rows: [{ total_budget: 800000, allocated_category: 'Engins BTP' }],
      });
      mockClient.query.mockResolvedValueOnce({
        rows: [{ total_actual: 600000, category: 'Engins BTP' }],
      });

      const report = await service.getBudgetVarianceReport('tenant-1', 2026);

      expect(report.totalBudget).toBe(800000);
      expect(report.totalActual).toBe(600000);
      expect(report.varianceAmount).toBe(-200000); // Économie de 200 000 DZD
      expect(report.variancePercentage).toBe(-25);
      expect(report.isOverBudget).toBe(false);
    });

    it('bascule sur le budget par défaut du Country Pack si aucun budget n est configuré (budget = 0)', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [{ currency: 'DZD' }] });
      mockClient.query.mockResolvedValueOnce({ rows: [] }); // Aucun budget en base (totalBudget = 0)
      mockClient.query.mockResolvedValueOnce({
        rows: [{ total_actual: 1200000, category: 'Poids Lourds' }],
      });

      const report = await service.getBudgetVarianceReport('tenant-1', 2026);

      // Pour DZD, le defaultAnnualMaintenanceBudget résolu doit être supérieur à 0
      expect(report.totalBudget).toBeGreaterThan(0);
      expect(report.totalActual).toBe(1200000);
    });

    it('ventile correctement les écarts pour un portefeuille multi-catégories', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [{ currency: 'DZD' }] });
      mockClient.query.mockResolvedValueOnce({
        rows: [
          { total_budget: 400000, allocated_category: 'Poids Lourds' },
          { total_budget: 600000, allocated_category: 'Engins BTP' },
        ],
      });
      mockClient.query.mockResolvedValueOnce({
        rows: [
          { total_actual: 500000, category: 'Poids Lourds' }, // Dépassement de 100 000
          { total_actual: 450000, category: 'Engins BTP' },   // Économie de 150 000
        ],
      });

      const report = await service.getBudgetVarianceReport('tenant-1', 2026);

      expect(report.totalBudget).toBe(1000000);
      expect(report.totalActual).toBe(950000);
      expect(report.varianceAmount).toBe(-50000);
      expect(report.isOverBudget).toBe(false);

      expect(report.categories.length).toBe(2);
      const pl = report.categories.find((c) => c.category === 'Poids Lourds');
      const btp = report.categories.find((c) => c.category === 'Engins BTP');

      expect(pl).toBeDefined();
      expect(pl?.budget).toBe(400000);
      expect(pl?.actual).toBe(500000);
      expect(pl?.variance).toBe(100000);

      expect(btp).toBeDefined();
      expect(btp?.budget).toBe(600000);
      expect(btp?.actual).toBe(450000);
      expect(btp?.variance).toBe(-150000);
    });
  });

  // =========================================================================
  // 5. INVARIANT INFAILLIBLE : PREUVES P1-P5 & ACTIONS COERCITIVES
  // =========================================================================
  describe('Invariant Infaillible : Preuve P1-P5 & Actions Coercitives', () => {
    it('interdit catégoriquement toute action coercitive sur preuve P4, P5 ou P4+P5 avec message explicite', () => {
      // P4 seul (saisie manuelle non vérifiée) -> REJET
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.SALARY_WITHHOLDING,
          [EvidenceLevel.P4_MANUAL_ENTRY],
          'Retenue carburant sur déclaration',
        );
      }).toThrow(
        expect.objectContaining({
          message: expect.stringMatching(/INVARIANT VIOLATION|bloquée : faisceau insuffisant/i),
        }),
      );

      // P5 seul (Heuristique/IA) -> REJET
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.VEHICLE_ADMINISTRATIVE_IMMOBILIZATION,
          [EvidenceLevel.P5_HEURISTIC_AI],
          'Score RUL dégradé',
        );
      }).toThrow(
        expect.objectContaining({
          message: expect.stringMatching(/INVARIANT VIOLATION|P5_HEURISTIC_AI/i),
        }),
      );

      // P4 + P5 combinés (deux preuves faibles) -> REJET
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.DISCIPLINARY_SUMMONS,
          [EvidenceLevel.P4_MANUAL_ENTRY, EvidenceLevel.P5_HEURISTIC_AI],
          'Signalement combiné indiciel',
        );
      }).toThrow(CoerciveActionForbiddenException);

      // Aucune preuve -> REJET avec mention de preuve manquante
      expect(() => {
        service.assertCoerciveActionPermitted(CoerciveActionType.LEGAL_FINE_TRANSFER, []);
      }).toThrow(
        expect.objectContaining({
          message: expect.stringMatching(/Aucune preuve fournie/i),
        }),
      );
    });

    it('interdit P2 seul (calcul physique déterministe) sans preuve matérielle de corroboration P3', () => {
      // P2 seul sans P3 (ex: siphonnage CUSUM sans PV atelier ou photo) -> REJET
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.SALARY_WITHHOLDING,
          [EvidenceLevel.P2_DETERMINISTIC_PROOF],
          'Vol CUSUM non corroboré sur le terrain',
        );
      }).toThrow(
        expect.objectContaining({
          message: expect.stringMatching(/P2_DETERMINISTIC_PROOF|faisceau insuffisant/i),
        }),
      );
    });

    it('autorise l action coercitive si P1 officiel est présent (seul ou combiné)', () => {
      // P1 seul (Texte JORADP / Contrôle ENACTA expiré) -> AUTORISÉ
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.VEHICLE_ADMINISTRATIVE_IMMOBILIZATION,
          [EvidenceLevel.P1_LEGAL_OFFICIAL],
          'Certificat ENACTA expiré',
        );
      }).not.toThrow();

      // P1 + P4 (Texte officiel + déclaration chauffeur) -> AUTORISÉ
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.LEGAL_FINE_TRANSFER,
          [EvidenceLevel.P1_LEGAL_OFFICIAL, EvidenceLevel.P4_MANUAL_ENTRY],
        );
      }).not.toThrow();

      // P1 + P5 (Texte officiel + score heuristique IA) -> AUTORISÉ
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.VEHICLE_ADMINISTRATIVE_IMMOBILIZATION,
          [EvidenceLevel.P1_LEGAL_OFFICIAL, EvidenceLevel.P5_HEURISTIC_AI],
        );
      }).not.toThrow();

      // P1 + P4 + P5 -> AUTORISÉ (P1 emporte la décision légale sur tous les signaux faibles)
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.LEGAL_FINE_TRANSFER,
          [EvidenceLevel.P1_LEGAL_OFFICIAL, EvidenceLevel.P4_MANUAL_ENTRY, EvidenceLevel.P5_HEURISTIC_AI],
        );
      }).not.toThrow();
    });

    it('autorise l action coercitive si P2 (calcul signé) est combiné avec P3 (constat matériel terrain)', () => {
      // P2 + P3 (Vol CUSUM signé + PV constatation physique réservoir forcé) -> AUTORISÉ
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.DISCIPLINARY_SUMMONS,
          [EvidenceLevel.P2_DETERMINISTIC_PROOF, EvidenceLevel.P3_FIELD_DOCUMENT],
          'Dossier DET complet avec photo et empreinte SHA-256',
        );
      }).not.toThrow();

      // P2 + P3 + P5 -> AUTORISÉ
      expect(() => {
        service.assertCoerciveActionPermitted(
          CoerciveActionType.SALARY_WITHHOLDING,
          [EvidenceLevel.P2_DETERMINISTIC_PROOF, EvidenceLevel.P3_FIELD_DOCUMENT, EvidenceLevel.P5_HEURISTIC_AI],
        );
      }).not.toThrow();
    });
  });

  // =========================================================================
  // 6. TDOE NORTH STAR METRIC (ANTI-GAMING, CAS LIMITES & FRONTIÈRES)
  // =========================================================================
  describe('TDOE North Star Metric (Anti-Gaming & Cas Limites)', () => {
    it('calcule rigoureusement le scénario end-to-end : 10 émises, 8 actionnées, 1 faute -> TDOE = 0.70 (70%)', () => {
      // Scénario explicite de la critique d expert §4.1 :
      // 10 décisions émises par règles actives
      // 8 décisions actionnées par le gestionnaire
      // 1 faute opérationnelle constatée (1/8 = 12.5% des décisions actionnées)
      // TDOE = (8 / 10) * (1 - 1 / 8) = 0.8 * 0.875 = 0.700 (70.0%)
      const res = service.calculateTdoe(10, 8, 1);

      expect(res.emittedCount).toBe(10);
      expect(res.actionedCount).toBe(8);
      expect(res.operationalFaultCount).toBe(1);
      expect(res.actionRate).toBe(0.8);
      expect(res.faultRate).toBe(0.125);
      expect(res.tdoeRatio).toBe(0.7);
      expect(res.isTargetAchieved).toBe(false); // Cible 75% non atteinte (70% < 75%)
      expect(res.isCriticalBreach).toBe(false);  // Seuil critique < 50% non franchi
    });

    it('gère le cas limite de division par zéro (0 décisions émises)', () => {
      const res = service.calculateTdoe(0, 0, 0);

      expect(res.tdoeRatio).toBe(0);
      expect(res.actionRate).toBe(0);
      expect(res.faultRate).toBe(0);
      expect(res.isCriticalBreach).toBe(false);
      expect(res.isTargetAchieved).toBe(false);
    });

    it('gère l inertie totale (10 émises, 0 actionnée) sans division par zéro dans faultRate', () => {
      const res = service.calculateTdoe(10, 0, 0);

      expect(res.actionRate).toBe(0);
      expect(res.faultRate).toBe(0);
      expect(res.tdoeRatio).toBe(0);
      expect(res.isCriticalBreach).toBe(true); // >= 10 émises et tdoe < 0.50
    });

    it('applique un clamping anti-gaming si les décisions actionnées dépassent les émises', () => {
      // Données incohérentes : actioned > emitted
      const res = service.calculateTdoe(5, 8, 0);

      expect(res.actionRate).toBe(1.0); // Clamped à 1.0 maximum
      expect(res.tdoeRatio).toBe(1.0);
      expect(res.isTargetAchieved).toBe(true);
    });

    it('teste avec exactitude la frontière critique à 0.50 pile poil', () => {
      // 10 émises, 5 actionnées, 0 faute -> actionRate = 0.5, faultRate = 0 -> TDOE = 0.500
      const boundaryRes = service.calculateTdoe(10, 5, 0);
      expect(boundaryRes.tdoeRatio).toBe(0.5);
      expect(boundaryRes.isCriticalBreach).toBe(false); // Strictly < 0.50 requis pour breach

      // 10 émises, 5 actionnées, 1 faute -> actionRate = 0.5, faultRate = 0.2 -> TDOE = 0.400
      const breachRes = service.calculateTdoe(10, 5, 1);
      expect(breachRes.tdoeRatio).toBe(0.4);
      expect(breachRes.isCriticalBreach).toBe(true); // 0.400 < 0.50 -> Déclenchement alerte rouge
    });

    it('atteint la cible d excellence (>= 75%) avec précision numérique exacte (toBeCloseTo)', () => {
      // 100 émises, 85 actionnées, 2 fautes -> actionRate = 0.85, faultRate = 2/85 = 0.0235 -> TDOE = 0.85 * 0.9765 = 0.830 (83%)
      const successRes = service.calculateTdoe(100, 85, 2);
      expect(successRes.tdoeRatio).toBeCloseTo(0.83, 2);
      expect(successRes.isTargetAchieved).toBe(true);
      expect(successRes.isCriticalBreach).toBe(false);
    });
  });

  // =========================================================================
  // 7. GESTION DES BUDGETS & LISTING
  // =========================================================================
  describe('listDecisions & setBudget', () => {
    it('listDecisions filtre correctement par statut lorsque spécifié', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await service.listDecisions('tenant-1', DecisionStatus.APPROVED);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('AND d.status = $2'),
        ['tenant-1', DecisionStatus.APPROVED],
      );
    });

    it('setBudget insère correctement une ligne de budget de maintenance', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await service.setBudget('tenant-1', {
        periodYear: 2026,
        periodMonth: 6,
        budgetAmount: 750000,
        allocatedCategory: 'Poids Lourds',
      });

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO maintenance_budgets'),
        ['tenant-1', 2026, 6, 750000, 'Poids Lourds'],
      );
    });
  });
});
