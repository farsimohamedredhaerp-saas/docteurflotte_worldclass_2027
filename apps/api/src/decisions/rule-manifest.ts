/**
 * Rule Manifest Canonique — DocteurFlotte Decision Engine
 *
 * Ce fichier est le REGISTRE UNIQUE et ÉNUMÉRABLE de toutes les règles
 * métier actives du Decision Engine, conformément à AGENTS.md §8.1.
 *
 * INVARIANT : Chaque règle avec status 'active' DOIT avoir au moins
 * un call-site de production réel et vérifié. Le test `rule-manifest.spec.ts`
 * asserte cet invariant à chaque build.
 *
 * FAMILLE DES RÈGLES :
 *   - PILIER_1_FISCAL    : Règles fiscales et comptables DGI/SCF
 *   - PILIER_2_TELEMETRY : Règles télématiques et physiques déterministes
 *   - PILIER_3_REGULATORY: Règles réglementaires et sécurité routière DZ
 *   - PILIER_4_PURCHASING: Règles achats, magasins PDR et atelier
 *   - OPERATIONAL        : Règles opérationnelles R1-R18 (safety, maintenance, coût)
 */

export type RuleFamily =
  | 'PILIER_1_FISCAL'
  | 'PILIER_2_TELEMETRY'
  | 'PILIER_3_REGULATORY'
  | 'PILIER_4_PURCHASING'
  | 'OPERATIONAL';

export type RuleStatus = 'active' | 'planned' | 'deprecated';

export interface RuleManifestEntry {
  /** Identifiant unique de la règle (ex: 'RULE-DEC-001', 'R1', 'RULE_09_RAS') */
  readonly id: string;
  /** Famille métier */
  readonly family: RuleFamily;
  /** Description courte en français */
  readonly description: string;
  /** Version sémantique de la règle */
  readonly version: string;
  /** Statut d'implémentation */
  readonly status: RuleStatus;
  /**
   * Liste des call-sites de production réels.
   * FORMAT : 'ClassName.methodName' ou 'ServiceName.functionName'
   * Pour status='active', cette liste NE DOIT PAS être vide.
   */
  readonly callSites: readonly string[];
  /** Niveau de preuve minimum requis pour une action coercitive */
  readonly minimumEvidenceLevel?: 'P1' | 'P2+P3' | 'P3' | 'P4' | 'P5';
  /** Verrou légal : true = taux imposé par la loi, non modifiable par tenant */
  readonly isLockedByLaw?: boolean;
  /** Référence légale algérienne */
  readonly legalReference?: string;
}

/**
 * Registre complet des règles métier DocteurFlotte.
 *
 * MISE À JOUR OBLIGATOIRE : Toute nouvelle règle activée en production
 * doit être enregistrée ici avec ses call-sites vérifiés avant déploiement.
 */
export const RULE_MANIFEST: readonly RuleManifestEntry[] = [
  // =========================================================================
  // OPÉRATIONNEL — Règles R1-R18 & RULE-DEC-001/002
  // =========================================================================
  {
    id: 'RULE-DEC-001',
    family: 'OPERATIONAL',
    description: 'Échéance kilométrique ou horaire de révision dépassée (Critique)',
    version: '1.2',
    status: 'active',
    callSites: [
      'DecisionRulesEngine.evaluateAsset',
      'DecisionsService.evaluateTenantDecisions',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'RULE-DEC-002',
    family: 'OPERATIONAL',
    description: 'Préavis d\'entretien préventif (> 85% du cycle atteint, seuil configurable)',
    version: '1.0',
    status: 'active',
    callSites: [
      'DecisionRulesEngine.evaluateAsset',
      'DecisionsService.evaluateTenantDecisions',
    ],
    minimumEvidenceLevel: 'P4',
  },
  {
    id: 'R1',
    family: 'OPERATIONAL',
    description: 'Critical Safety : dérive/défaut critique → émission carte sécurité + verrou coercitif',
    version: '1.0',
    status: 'active',
    callSites: [
      'ProactiveAnomalyDaemonService.processDetectedDrift',
      'DecisionsService.assertCoerciveActionPermitted',
      'TelemetryWorkerService.evaluateInlineRules',
    ],
    minimumEvidenceLevel: 'P1',
    isLockedByLaw: true,
    legalReference: 'Code de la Route DZ Art. 87 — Obligation de mise hors service d\'un véhicule défaillant',
  },
  {
    id: 'R2',
    family: 'OPERATIONAL',
    description: 'Scheduling : planification préventive automatique à l\'approche de l\'échéance',
    version: '1.0',
    status: 'active',
    callSites: [
      'DecisionRulesEngine.evaluateAsset',
      'DecisionsService.evaluateTenantDecisions',
    ],
    minimumEvidenceLevel: 'P4',
  },
  {
    id: 'R3',
    family: 'OPERATIONAL',
    description: 'Inventory : alerte stock pièces critique sous seuil de réapprovisionnement',
    version: '1.0',
    status: 'planned',
    callSites: [],
  },
  {
    id: 'R4',
    family: 'OPERATIONAL',
    description: 'Cost : contrôle dépassement budget maintenance mensuel/annuel par actif',
    version: '1.0',
    status: 'active',
    callSites: [
      'DecisionsService.getBudgetVarianceReport',
    ],
    minimumEvidenceLevel: 'P4',
  },
  {
    id: 'R5',
    family: 'OPERATIONAL',
    description: 'Budget Arbitration : arbitrage SAD→ADS en DZD — décision IA validée humain',
    version: '1.0',
    status: 'active',
    callSites: [
      'DecisionsService.approveDecision',
      'DraftActionManagerService.commitDraft',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'R6',
    family: 'OPERATIONAL',
    description: 'Réconciliation Naftal : détection de siphonnage carburant via CUSUM thermique',
    version: '1.0',
    status: 'active',
    callSites: [
      'CusumLegalClerkService.generateAuditReport',
      'CusumLegalClerkService.evaluateTelemetryFuelFrame',
      'FuelTheftAuditController.evaluateIncident',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'R7',
    family: 'OPERATIONAL',
    description: 'Variance : écart odomètre CAN vs GPS ≥ ±50 km → alerte et quarantaine',
    version: '1.0',
    status: 'active',
    callSites: [
      'AssetsService.recordMeterReading',
      'OperationalEvidenceService.recordEvidence',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'R8',
    family: 'OPERATIONAL',
    description: 'Fuel Anomaly : plein fantôme, surcapacité, carte Naftal incohérente',
    version: '1.0',
    status: 'active',
    callSites: [
      'FuelScannerService.scanAndReconcile',
      'FuelTheftAuditController.evaluateIncident',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'R9',
    family: 'OPERATIONAL',
    description: 'Tires : alerte sur micro-glissement embrayage / usure pneumatique prématurée',
    version: '1.0',
    status: 'planned',
    callSites: [],
  },
  {
    id: 'R10',
    family: 'OPERATIONAL',
    description: 'Doc Compliance : expiration carte grise, assurance, vignette, visite ENACTA',
    version: '1.0',
    status: 'active',
    callSites: [
      'AlgerianRegulatoryGateService.evaluateVehicleRegulatoryCompliance',
      'DispatchDecisionController.evaluateAndAssign',
      'DecisionGovernanceService.evaluateTenantDispatch',
    ],
    minimumEvidenceLevel: 'P1',
    isLockedByLaw: true,
    legalReference: 'Arrêté ENACTA — Périodicité obligatoire contrôle technique',
  },
  {
    id: 'R11',
    family: 'OPERATIONAL',
    description: 'Risk Scoring : score de risque VHI / arbitrage actuariel Weibull',
    version: '1.0',
    status: 'active',
    callSites: [
      'ActuarialArbitrageService.computeArbitrage',
    ],
    minimumEvidenceLevel: 'P5',
  },
  {
    id: 'R12',
    family: 'OPERATIONAL',
    description: 'Coercive Gate : validation preuve P1 ou P2+P3 obligatoire avant action coercitive',
    version: '1.0',
    status: 'active',
    callSites: [
      'DecisionsService.assertCoerciveActionPermitted',
      'DecisionsService.approveDecision',
    ],
    minimumEvidenceLevel: 'P1',
    isLockedByLaw: true,
    legalReference: 'AGENTS.md §6 — Zero Trust + Fail-Closed pour actions coercitives',
  },
  {
    id: 'R13',
    family: 'OPERATIONAL',
    description: 'SoD (Separation of Duties) : demandeur ≠ approbateur pour toute décision arbitrée',
    version: '1.0',
    status: 'active',
    callSites: [
      'DecisionsService.approveDecision',
      'DraftActionManagerService.commitDraft',
    ],
    minimumEvidenceLevel: 'P4',
  },
  {
    id: 'R14',
    family: 'OPERATIONAL',
    description: 'TDOE : calcul du Taux de Décisions Opposables Exécutées sans Faute',
    version: '1.0',
    status: 'active',
    callSites: [
      'DecisionsService.calculateTdoe',
      'SignalRuleExecutionService.getPersistedTdoeSnapshot',
    ],
    minimumEvidenceLevel: 'P4',
  },
  {
    id: 'R15',
    family: 'OPERATIONAL',
    description: 'Cooldown Anti-Echo : période de suppression d\'alertes dupliquées (72h)',
    version: '1.0',
    status: 'active',
    callSites: [
      'ProactiveAnomalyDaemonService.hasActiveCooldown',
      'ProactiveAnomalyDaemonService.processDetectedDrift',
    ],
    minimumEvidenceLevel: 'P4',
  },
  {
    id: 'R16',
    family: 'OPERATIONAL',
    description: 'DVIR Block : blocage dispatch automatique sur défaut critique non levé',
    version: '1.0',
    status: 'active',
    callSites: [
      'DvirService.hasActiveCriticalDvirBlock',
      'DvirService.submitReport',
    ],
    minimumEvidenceLevel: 'P3',
  },
  {
    id: 'R17',
    family: 'OPERATIONAL',
    description: 'J1939 Idle Detection : détection ralenti prolongé injustifié > 20 min (double confirmation)',
    version: '1.0',
    status: 'active',
    callSites: [
      'StatefulJ1939EngineService.processAndPersistIdlePacket',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'R18',
    family: 'OPERATIONAL',
    description: 'Evidence Quarantine : mise en quarantaine automatique des données télémétrie non résolues',
    version: '1.0',
    status: 'active',
    callSites: [
      'OperationalEvidenceService.quarantineTelemetry',
      'TelemetryIngestionController.ingestFlespiFailoverStream',
    ],
    minimumEvidenceLevel: 'P4',
  },

  // =========================================================================
  // PILIER 1 — FISCAL & COMPTABLE (DGI/SCF)
  // =========================================================================
  {
    id: 'RULE_09_RAS',
    family: 'PILIER_1_FISCAL',
    description: 'Retenue à la Source IBS & TVA Autoliquidée (Art. 156 CIDTA, Art. 83 CTCA)',
    version: '1.0',
    status: 'active',
    callSites: [
      'FiscalEventService.createEventFromDocument',
    ],
    minimumEvidenceLevel: 'P1',
    isLockedByLaw: true,
    legalReference: 'Art. 156 CIDTA & Art. 83 CTCA',
  },
  {
    id: 'RULE_10_GUARANTEE_WITHHOLDING',
    family: 'PILIER_1_FISCAL',
    description: 'Retenue de Garantie Marchés BTPH (Décret 15-247)',
    version: '1.0',
    status: 'planned',
    callSites: [],
    legalReference: 'Décret 15-247',
  },
  {
    id: 'RULE_11_STAMP_DUTY',
    family: 'PILIER_1_FISCAL',
    description: 'Droit de Timbre & Plafond Espèces (Art. 258 Code du Timbre, Art. 169 CIDTA)',
    version: '1.0',
    status: 'active',
    callSites: [
      'FiscalEventService.createEventFromDocument',
    ],
    minimumEvidenceLevel: 'P1',
    isLockedByLaw: true,
    legalReference: 'Art. 258 Code du Timbre & Art. 169 CIDTA',
  },
  {
    id: 'RULE_12_F20_FRANCHISE',
    family: 'PILIER_1_FISCAL',
    description: 'Achats en Franchise de Taxe (F20/AAPI) — Art. 42 CTCA',
    version: '1.0',
    status: 'planned',
    callSites: [],
    isLockedByLaw: true,
    legalReference: 'Art. 42 CTCA',
  },
  {
    id: 'RULE_13_VAT_FORFEITURE',
    family: 'PILIER_1_FISCAL',
    description: 'Déchéance des Droits de Déduction TVA (Art. 34 CTCA)',
    version: '1.0',
    status: 'planned',
    callSites: [],
    isLockedByLaw: true,
    legalReference: 'Art. 34 CTCA',
  },

  // =========================================================================
  // PILIER 2 — TÉLÉMATIQUE & PHYSIQUE DÉTERMINISTE
  // =========================================================================
  {
    id: 'RULE_T01_CUSUM',
    family: 'PILIER_2_TELEMETRY',
    description: 'Siphonnage Carburant CUSUM + Compensation Thermique/Topographique',
    version: '1.0',
    status: 'active',
    callSites: [
      'CusumLegalClerkService.generateAuditReport',
      'CusumLegalClerkService.evaluateTelemetryFuelFrame',
      'TelemetryStorageService.persistCanonicalEventBatch',
      'FuelTheftAuditController.evaluateIncident',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'RULE_T02_GHOST_REFUEL',
    family: 'PILIER_2_TELEMETRY',
    description: 'Plein Fantôme & Incohérence Cartes Naftal (surcapacité, vitesse max Valhalla)',
    version: '1.0',
    status: 'active',
    callSites: [
      'FuelScannerService.scanAndReconcile',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'RULE_T03_CYLINDER_HEAD',
    family: 'PILIER_2_TELEMETRY',
    description: 'Anti-Voilage Culasse EWMA (ΔT huile-eau, T_eau)',
    version: '1.0',
    status: 'planned',
    callSites: [],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'RULE_T04_IDLE_WASTE',
    family: 'PILIER_2_TELEMETRY',
    description: 'Ralenti Prolongé Injustifié (J1939 RPM/PTO/vitesse, double confirmation 20 min)',
    version: '1.1',
    status: 'active',
    callSites: [
      'StatefulJ1939EngineService.processAndPersistIdlePacket',
      'TelemetryStorageService.persistCanonicalEventBatch',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
  {
    id: 'RULE_T05_CLUTCH_SLIP',
    family: 'PILIER_2_TELEMETRY',
    description: 'Micro-Glissement Embrayage (SPN 513/191/524)',
    version: '1.0',
    status: 'planned',
    callSites: [],
    minimumEvidenceLevel: 'P2+P3',
  },

  // =========================================================================
  // PILIER 3 — RÉGLEMENTAIRE & SÉCURITÉ ROUTIÈRE DZ
  // =========================================================================
  {
    id: 'RULE_R01_ENACTA',
    family: 'PILIER_3_REGULATORY',
    description: 'Contrôle Technique Automobile Périodique (ENACTA)',
    version: '1.0',
    status: 'active',
    callSites: [
      'AlgerianRegulatoryGateService.evaluateVehicleRegulatoryCompliance',
      'DispatchDecisionController.evaluateAndAssign',
      'DecisionGovernanceService.evaluateTenantDispatch',
    ],
    minimumEvidenceLevel: 'P1',
    isLockedByLaw: true,
    legalReference: 'ENACTA — Arrêté 25 Joumada 1424',
  },
  {
    id: 'RULE_R02_DRIVING_HOURS',
    family: 'PILIER_3_REGULATORY',
    description: 'Temps de Conduite & Repos (Code de la Route DZ, AETR)',
    version: '1.0',
    status: 'planned',
    callSites: [],
    isLockedByLaw: true,
    legalReference: 'Code de la Route DZ & Convention AETR',
  },
  {
    id: 'RULE_R03_COLD_CHAIN',
    family: 'PILIER_3_REGULATORY',
    description: 'Intégrité Chaîne du Froid Reefer (Normes DSV Algérie)',
    version: '1.0',
    status: 'planned',
    callSites: [],
    minimumEvidenceLevel: 'P2+P3',
    legalReference: 'Normes DSV Algérie — Réglementation transport frigorifique',
  },

  // =========================================================================
  // PILIER 4 — ACHATS, MAGASINS PDR & ATELIER
  // =========================================================================
  {
    id: 'RULE_A01_THREE_WAY_MATCH',
    family: 'PILIER_4_PURCHASING',
    description: 'Rapprochement 3-Voies (Facture / BC / BL) — SCF & NIF DGI',
    version: '1.0',
    status: 'planned',
    callSites: [],
    minimumEvidenceLevel: 'P1',
    legalReference: 'SCF Algérien — Décret exécutif 08-156',
  },
  {
    id: 'RULE_A02_SPARE_PARTS_SERIAL',
    family: 'PILIER_4_PURCHASING',
    description: 'Traçabilité Sérialisée PDR (OEM, ratio 2.5x)',
    version: '1.0',
    status: 'planned',
    callSites: [],
    minimumEvidenceLevel: 'P3',
  },
  {
    id: 'RULE_A03_ODOMETER_CHECK',
    family: 'PILIER_4_PURCHASING',
    description: 'Contrôle Odométrique (CAN SPN 245, ±50 km)',
    version: '1.0',
    status: 'active',
    callSites: [
      'AssetsService.recordMeterReading',
      'OperationalEvidenceService.recordEvidence',
    ],
    minimumEvidenceLevel: 'P2+P3',
  },
] as const;

/**
 * Accès rapide par ID.
 * Utilisé par le moteur décisionnel pour enrichir les événements
 * avec les métadonnées de la règle déclenchante.
 */
export const RULE_BY_ID: Readonly<Record<string, RuleManifestEntry>> = Object.fromEntries(
  RULE_MANIFEST.map((r) => [r.id, r]),
);

/**
 * Résout une règle depuis le manifeste canonique (Fail-Closed).
 * Empêche toute émission de signal avec un ID ou une version non déclarée.
 */
export function getRuleMetadata(ruleId: string): RuleManifestEntry {
  const entry = RULE_BY_ID[ruleId];
  if (!entry) {
    throw new Error(
      `[RULE_MANIFEST_VIOLATION] Règle '${ruleId}' non enregistrée dans le Rule Manifest canonique.`,
    );
  }
  return entry;
}

/**
 * Règles actives uniquement — utilisé pour le calcul TDOE et l'audit.
 */
export const ACTIVE_RULES: readonly RuleManifestEntry[] = RULE_MANIFEST.filter(
  (r) => r.status === 'active',
);

/**
 * Règles actives avec verrou légal — ne peuvent être modifiées par aucun tenant.
 */
export const LOCKED_BY_LAW_RULES: readonly RuleManifestEntry[] = RULE_MANIFEST.filter(
  (r) => r.status === 'active' && r.isLockedByLaw === true,
);
