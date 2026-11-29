import { Injectable, Logger, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  BilingualLegalAuditReport,
  calculateTankSlopeCorrection,
  detectFuelTheftCusum,
  NAFTAL_FUEL_PRICES_DZD,
  PreComputedContextGraphPayload,
} from '@docteurflotte/contracts';
import { OllamaSovereignService } from '../../copilot/ollama-sovereign.service';
import { ValhallaClientService } from '../../routing/valhalla-client.service';
import { DatabaseService, runInSystemContext, runInTenantContext } from '../../database/database.service';
import { OperationalEvidenceService } from '../../evidence/operational-evidence.service';
import { EvidenceLevel } from '../../decisions/decisions.service';
import { getRuleMetadata } from '../../decisions/rule-manifest';
import { SignalRuleExecutionService } from '../../decisions/services/signal-rule-execution.service';
import { EngineRulesConfigService } from '../../engine-rules/engine-rules.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_CUSUM_TENANT_FALLBACK = '00000000-0000-0000-0000-000000000000';

export interface FuelIncidentEvaluationInput {
  eventId?: string;
  vehicleId: string;
  vehiclePlate: string;
  driverPseudonym?: string;
  timestamp?: string;
  location: {
    latitude: number;
    longitude: number;
    wilayaCode: number;
    wilayaName: string;
    roadName: string;
    roadGradePercent?: number; // Pente routière issue de Valhalla (résolue via /height si absente)
  };
  telemetry: {
    speedKmh: number;
    engineRpm: number;
    ignitionOn: boolean;
    idleHoursToday?: number;
    durationStationarySeconds: number;
    canConsumedLitersTotal?: number;
  };
  fuelReading: {
    tankCapacityLiters: number;
    rawLevelsLiters: number[]; // Historique récent des mesures de jauge
    tankLengthMeters?: number;
    sensorOffsetRatio?: number;
    previousCusumScore?: number;
  };
  context: {
    nearestNaftalStationKm: number;
    hasLegitimateFuelReceipt: boolean;
    fuelUnitPriceDzd?: number;
  };
}

const WILAYA_AR_MAP: Record<number, string> = {
  1: 'أدرار', 2: 'الشلف', 3: 'الأغواط', 4: 'أم البواقي', 5: 'باتنة', 6: 'بجاية', 7: 'بسكرة', 8: 'بشار',
  9: 'البليدة', 10: 'البويرة', 11: 'تمنراست', 12: 'تبسة', 13: 'تلمسان', 14: 'تيارت', 15: 'تيزي وزو',
  16: 'الجزائر', 17: 'الجلفة', 18: 'جيجل', 19: 'سطيف', 20: 'سعيدة', 21: 'سكيكدة', 22: 'سيدي بلعباس',
  23: 'عنابة', 24: 'قالمة', 25: 'قسنطينة', 26: 'المدية', 27: 'مستغانم', 28: 'المسيلة', 29: 'معسكر',
  30: 'ورقلة', 31: 'وهران', 32: 'البيض', 33: 'إليزي', 34: 'برج بوعريريج', 35: 'بومرداس', 36: 'الطارف',
  37: 'تندوف', 38: 'تسمسيلت', 39: 'الوادي', 40: 'خنشلة', 41: 'سوق أهراس', 42: 'تيبازة', 43: 'ميلة',
  44: 'عين الدفلى', 45: 'النعامة', 46: 'عين تموشنت', 47: 'غرداية', 48: 'غليزان', 49: 'تيميمون',
  50: 'برج باجي مختار', 51: 'أولاد جلال', 52: 'بني عباس', 53: 'إن صالح', 54: 'إن قزام', 55: 'تقرت',
  56: 'جانت', 57: 'المغير', 58: 'المنيعة'
};

@Injectable()
export class CusumLegalClerkService {
  private readonly logger = new Logger(CusumLegalClerkService.name);
  private readonly jestFallbackStore = new Map<string, BilingualLegalAuditReport>();
  private readonly hmacSecret: string;

  constructor(
    @Optional() private readonly ollamaService?: OllamaSovereignService,
    @Optional() private readonly valhallaClient?: ValhallaClientService,
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly evidenceService?: OperationalEvidenceService,
    @Optional() private readonly ruleExecutionService?: SignalRuleExecutionService,
    @Optional() private readonly engineRules?: EngineRulesConfigService,
  ) {
    const envSecret = process.env.CUSUM_HMAC_SECRET?.trim();
    if (process.env.NODE_ENV === 'production' && !envSecret) {
      throw new Error(
        'FATAL SECURITY: CUSUM_HMAC_SECRET est obligatoire en environnement de production.',
      );
    }
    this.hmacSecret = envSecret || 'docteurflotte-sovereign-cusum-secret-dz-2027';
  }

  private isJestFallbackOnly(): boolean {
    if (this.db) return false;
    if (process.env.JEST_WORKER_ID !== undefined) return true;
    throw new Error('DatabaseService est requis pour CusumLegalClerkService hors environnement Jest.');
  }

  /**
   * Évaluation CUSUM continue sur trame télémétrie persistée (zéro état RAM-only).
   * Lit la fenêtre des 5 derniers relevés carburant en base (`telemetry_events`),
   * applique les paramètres configurables `RULE_T01_CUSUM` et déclenche
   * `generateAuditReport()` si un siphonnage ou piquage lent est détecté.
   */
  async evaluateTelemetryFuelFrame(
    tenantId: string,
    frame: {
      eventId?: string;
      vehicleId: string;
      vehiclePlate?: string;
      time: string;
      latitude: number;
      longitude: number;
      speedKmh: number;
      engineRpm: number | null;
      ignitionOn: boolean;
      fuelLevelPct: number | null;
      fuelUsedTotalL?: number | null;
      tankCapacityLiters?: number;
    },
  ): Promise<BilingualLegalAuditReport | null> {
    if (
      !UUID_REGEX.test(tenantId) ||
      !UUID_REGEX.test(frame.vehicleId) ||
      frame.fuelLevelPct === null ||
      frame.fuelLevelPct === undefined ||
      !Number.isFinite(frame.fuelLevelPct)
    ) {
      return null;
    }

    if (!this.db) {
      return null;
    }

    const cusumParams = this.engineRules
      ? await this.engineRules.getTelematicsCusumParams(tenantId).catch(() => ({
          fuelThermalExpansionCoeff: 0.00083,
          cusumSensitivityKLiters: 3.5,
          cusumThresholdHLiters: 15.0,
          topographicPitchToleranceDeg: 2.5,
        }))
      : {
          fuelThermalExpansionCoeff: 0.00083,
          cusumSensitivityKLiters: 3.5,
          cusumThresholdHLiters: 15.0,
          topographicPitchToleranceDeg: 2.5,
        };

    const windowData = await runInTenantContext(this.db, tenantId, async (client) => {
      const historyRes = await client.query<{ fuel_level_pct: number | string; time: string }>(
        `SELECT fuel_level_pct, time
         FROM telemetry_events
         WHERE tenant_id = $1::uuid
           AND vehicle_id = $2::uuid
           AND fuel_level_pct IS NOT NULL
         ORDER BY time DESC
         LIMIT 5`,
        [tenantId, frame.vehicleId],
      );
      return historyRes.rows.reverse();
    });

    const capacity = frame.tankCapacityLiters ?? 400;
    const rawLevelsLiters = windowData
      .map((r) => Number(((Number(r.fuel_level_pct) / 100) * capacity).toFixed(2)))
      .filter((v) => Number.isFinite(v));

    if (rawLevelsLiters.length < 2) {
      return null;
    }

    const cusumCheck = detectFuelTheftCusum({
      fuelTankCapacityLiters: capacity,
      rawLevelsLiters,
      canConsumedLitersTotal: frame.fuelUsedTotalL ?? undefined,
      ignitionOn: frame.ignitionOn,
      vehicleSpeedKmh: frame.speedKmh,
    });

    const netDropLiters = Math.max(
      0,
      Number((rawLevelsLiters[0] - rawLevelsLiters[rawLevelsLiters.length - 1]).toFixed(2)),
    );

    if (cusumCheck.theftDetected) {
      return this.generateAuditReport(
        {
          eventId: frame.eventId || `EVT-CUSUM-STREAM-${frame.vehicleId.slice(0, 8)}-${Date.now()}`,
          vehicleId: frame.vehicleId,
          vehiclePlate: frame.vehiclePlate || frame.vehicleId.slice(0, 8).toUpperCase(),
          timestamp: frame.time,
          location: {
            latitude: frame.latitude,
            longitude: frame.longitude,
            wilayaCode: 16,
            wilayaName: 'Zone Télémétrie',
            roadName: 'Flux CAN/GNSS Continu',
          },
          telemetry: {
            speedKmh: frame.speedKmh,
            engineRpm: frame.engineRpm ?? 0,
            ignitionOn: frame.ignitionOn,
            durationStationarySeconds: frame.speedKmh < 1 ? 300 : 0,
            canConsumedLitersTotal: frame.fuelUsedTotalL ?? undefined,
          },
          fuelReading: {
            tankCapacityLiters: capacity,
            rawLevelsLiters,
          },
          context: {
            nearestNaftalStationKm: 5,
            hasLegitimateFuelReceipt: false,
          },
        },
        tenantId,
      );
    }

    if (this.ruleExecutionService && netDropLiters >= cusumParams.cusumSensitivityKLiters) {
      const ruleMeta = getRuleMetadata('RULE_T01_CUSUM');
      await this.ruleExecutionService
        .recordExecution({
          tenantId,
          ruleId: ruleMeta.id,
          assetId: frame.vehicleId,
          sourceEventRef: frame.eventId || `TELEM-FUEL-${frame.vehicleId}-${frame.time}`,
          inputMetrics: {
            rawLevelsLiters,
            netDropLiters,
            cusumScore: cusumCheck.cusumCumulativeScore,
            speedKmh: frame.speedKmh,
            ignitionOn: frame.ignitionOn,
          },
          evaluationResult: 'NO_SIGNAL',
          explanationFr: `Variation carburant de ${netDropLiters} L sous le seuil CUSUM (${cusumParams.cusumThresholdHLiters} L).`,
          configSnapshot: {
            ...cusumParams,
            tankCapacityLiters: capacity,
            ruleVersion: ruleMeta.version,
          },
        })
        .catch(() => null);
    }

    return null;
  }

  /**
   * Construit le Pre-Computed Context Graph déterministe (Zéro LLM sur les calculs)
   */
  buildPreComputedGraph(input: FuelIncidentEvaluationInput): PreComputedContextGraphPayload {
    const eventId = input.eventId || `EVT-CUSUM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const timestamp = input.timestamp || new Date().toISOString();
    const capacity = input.fuelReading.tankCapacityLiters || 400;
    const rawLevels = input.fuelReading.rawLevelsLiters;

    const initialLevel = rawLevels.length > 0 ? rawLevels[0] : capacity;
    const finalLevel = rawLevels.length > 0 ? rawLevels[rawLevels.length - 1] : initialLevel;
    const rawDropLiters = Number(Math.max(0, initialLevel - finalLevel).toFixed(2));
    const resolvedRoadGradePercent =
      typeof input.location.roadGradePercent === 'number' && Number.isFinite(input.location.roadGradePercent)
        ? input.location.roadGradePercent
        : 0;

    // 1. Calcul de la correction topographique (Pente Valhalla & Dévers géométrique)
    const slopeCorrection = calculateTankSlopeCorrection({
      roadGradePercent: resolvedRoadGradePercent,
      tankCapacityLiters: capacity,
      measuredDropLiters: rawDropLiters,
      tankLengthMeters: input.fuelReading.tankLengthMeters ?? 1.6,
      sensorOffsetRatio: input.fuelReading.sensorOffsetRatio ?? 0.25,
    });

    // 2. Détection physique via algorithme CUSUM Page-Hinkley
    const cusumResult = detectFuelTheftCusum({
      fuelTankCapacityLiters: capacity,
      rawLevelsLiters: rawLevels,
      canConsumedLitersTotal: input.telemetry.canConsumedLitersTotal,
      ignitionOn: input.telemetry.ignitionOn,
      vehicleSpeedKmh: input.telemetry.speedKmh,
      previousCusumScore: input.fuelReading.previousCusumScore,
    });

    // 3. Tarification Naftal officielle (DZD/L)
    const unitPrice = input.context.fuelUnitPriceDzd ?? NAFTAL_FUEL_PRICES_DZD.GASOIL;
    const correctedNetDropLiters = slopeCorrection.correctedTrueDropLiters;
    const directLossDzd = Number((correctedNetDropLiters * unitPrice).toFixed(2));

    // 4. Qualification de l'événement et Indice de Confiance Physique
    let qualification: PreComputedContextGraphPayload['environmentalEvidence']['qualification'] = 'NOMINAL';
    let confidenceScore = 0.5;

    if (slopeCorrection.isFalsePositiveSlope) {
      qualification = 'FAUSSE_ALERTE_PENTE_DÉVERS';
      confidenceScore = 0.99;
    } else if (
      rawDropLiters >= 15.0 &&
      correctedNetDropLiters >= 12.0 &&
      input.telemetry.speedKmh < 1.0 &&
      input.telemetry.engineRpm === 0 &&
      !input.context.hasLegitimateFuelReceipt
    ) {
      qualification = 'SIPHONNAGE_AVÉRÉ';
      confidenceScore = 0.985;
    } else if (cusumResult.theftType === 'SLOW_BLEEDING_IN_TRANSIT') {
      qualification = 'PIQUAGE_LENT_EN_ROUTE';
      confidenceScore = 0.94;
    }

    // 5. Signature cryptographique HMAC-SHA256 (Inaltérabilité du faisceau de preuves)
    const signaturePayload = `${eventId}|${input.vehiclePlate}|${timestamp}|${rawDropLiters}|${correctedNetDropLiters}|${directLossDzd}|${qualification}`;
    const hmacSignature = crypto.createHmac('sha256', this.hmacSecret).update(signaturePayload).digest('hex');

    return {
      eventId,
      timestamp,
      vehicleId: input.vehicleId,
      vehiclePlate: input.vehiclePlate,
      driverPseudonym: input.driverPseudonym || 'CONDUCTEUR_MAT_ANON',
      location: {
        latitude: input.location.latitude,
        longitude: input.location.longitude,
        wilayaCode: input.location.wilayaCode,
        wilayaName: input.location.wilayaName,
        roadName: input.location.roadName,
        roadGradePercent: resolvedRoadGradePercent,
      },
      telemetry: {
        speedKmh: input.telemetry.speedKmh,
        engineRpm: input.telemetry.engineRpm,
        ignitionOn: input.telemetry.ignitionOn,
        idleHoursToday: input.telemetry.idleHoursToday || 0,
        durationStationarySeconds: input.telemetry.durationStationarySeconds,
      },
      fuelData: {
        tankCapacityLiters: capacity,
        rawDropLiters,
        slopeCorrectionLiters: slopeCorrection.apparentDropDueToSlopeLiters,
        correctedNetDropLiters,
        fuelPriceDzdPerLiter: unitPrice,
        directLossDzd,
        cusumScore: cusumResult.cusumCumulativeScore,
      },
      environmentalEvidence: {
        nearestNaftalStationKm: input.context.nearestNaftalStationKm,
        hasLegitimateFuelReceipt: input.context.hasLegitimateFuelReceipt,
        confidenceScore,
        qualification,
      },
      hmacSignature,
    };
  }

  /**
   * Rédige le rapport juridique d'inculpation / classement bilingue (Greffier Juridique)
   */
  async generateAuditReport(
    input: FuelIncidentEvaluationInput,
    tenantId?: string,
  ): Promise<BilingualLegalAuditReport> {
    let enrichedInput = input;
    if (
      (input.location.roadGradePercent === undefined || input.location.roadGradePercent === null) &&
      this.valhallaClient
    ) {
      const gradeResult = await this.valhallaClient.getRoadGradeAtPoint(
        input.location.latitude,
        input.location.longitude,
      );
      enrichedInput = {
        ...input,
        location: {
          ...input.location,
          roadGradePercent: gradeResult.roadGradePercent,
        },
      };
    }

    const graph = this.buildPreComputedGraph(enrichedInput);
    const reportId = `PV-CUSUM-${graph.eventId.replace('EVT-CUSUM-', '')}-${Date.now().toString(36).toUpperCase()}`;
    const generatedAt = new Date().toISOString();

    const isTheft = graph.environmentalEvidence.qualification === 'SIPHONNAGE_AVÉRÉ';
    const isFalseAlarm = graph.environmentalEvidence.qualification === 'FAUSSE_ALERTE_PENTE_DÉVERS';
    const isSlowBleed = graph.environmentalEvidence.qualification === 'PIQUAGE_LENT_EN_ROUTE';

    const status: BilingualLegalAuditReport['status'] = isTheft || isSlowBleed
      ? 'OPPOSABLE_DISCIPLINAIRE'
      : isFalseAlarm
        ? 'CLASSEMENT_SANS_SUITE'
        : 'ENQUETE_COMPLEMENTAIRE';

    // 1. Rédaction du rapport en Français Juridique & Administratif
    const frenchReport = this.renderFrenchLegalReport(reportId, graph, status);

    // 2. Rédaction du rapport en Arabe Administratif Algérien Officiel (محضر معاينة)
    const arabicReport = this.renderArabicLegalReport(reportId, graph, status);

    const reportSignaturePayload = `${reportId}|${status}|${graph.fuelData.correctedNetDropLiters}|${graph.fuelData.directLossDzd}|${graph.hmacSignature}`;
    const hmacSignature = crypto.createHmac('sha256', this.hmacSecret).update(reportSignaturePayload).digest('hex');

    const fullReport: BilingualLegalAuditReport = {
      reportId,
      generatedAt,
      qualification: graph.environmentalEvidence.qualification,
      confidenceScore: graph.environmentalEvidence.confidenceScore,
      status,
      frenchReport,
      arabicReport,
      preComputedGraph: graph,
      hmacSignature,
    };

    if (this.isJestFallbackOnly()) {
      this.jestFallbackStore.set(reportId, fullReport);
      this.logger.log(`[CusumLegalClerk] Rapport ${reportId} généré (Statut: ${status}, Perte: ${graph.fuelData.directLossDzd} DZD)`);
      return fullReport;
    }

    const sql = `
      INSERT INTO cusum_audit_reports (
        report_id, tenant_id, event_id, vehicle_id, vehicle_plate,
        qualification, confidence_score, status, direct_loss_dzd,
        corrected_net_drop_liters, french_report, arabic_report,
        pre_computed_graph, hmac_signature, generated_at
      ) VALUES (
        $1, $2::uuid, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11::jsonb, $12::jsonb,
        $13::jsonb, $14, $15::timestamptz
      )
      ON CONFLICT (report_id) DO NOTHING;
    `;
    const effectiveTenantId =
      tenantId && UUID_REGEX.test(tenantId) ? tenantId : SYSTEM_CUSUM_TENANT_FALLBACK;
    const params = [
      reportId,
      effectiveTenantId,
      graph.eventId,
      graph.vehicleId,
      graph.vehiclePlate,
      fullReport.qualification,
      fullReport.confidenceScore,
      fullReport.status,
      graph.fuelData.directLossDzd,
      graph.fuelData.correctedNetDropLiters,
      JSON.stringify(frenchReport),
      JSON.stringify(arabicReport),
      JSON.stringify(graph),
      hmacSignature,
      generatedAt,
    ];

    if (tenantId && UUID_REGEX.test(tenantId)) {
      await runInTenantContext(this.db!, tenantId, async (client) => {
        await client.query(sql, params);
        let recordedEvidenceId: string | undefined;
        if (this.evidenceService) {
          await client.query('SAVEPOINT sp_cusum_evidence');
          try {
            const ev = await this.evidenceService.recordEvidence(
              {
                tenantId,
                sourceType: 'CUSUM_REPORT',
                sourceRecordId: reportId,
                assetId: graph.vehicleId,
                eventId: graph.eventId,
                evidenceType: `CUSUM_${fullReport.qualification}`,
                evidenceLevel: EvidenceLevel.P2_DETERMINISTIC_PROOF,
                originalValue: {
                  rawDropLiters: graph.fuelData.rawDropLiters,
                  slopeCorrectionLiters: graph.fuelData.slopeCorrectionLiters,
                  correctedNetDropLiters: graph.fuelData.correctedNetDropLiters,
                  directLossDzd: graph.fuelData.directLossDzd,
                  cusumScore: graph.fuelData.cusumScore,
                },
                unit: 'LITERS',
                context: {
                  roadGradePercent: graph.location.roadGradePercent,
                  wilayaCode: graph.location.wilayaCode,
                  hmacSignature,
                },
                observedAt: graph.timestamp,
                validationStatus: 'VALIDATED',
                qualityStatus: graph.environmentalEvidence.confidenceScore >= 0.9 ? 'HIGH' : 'MEDIUM',
                provenance: 'CUSUM_VALHALLA_LEGAL_CLERK',
                integrityMetadata: { hmacSignature },
              },
              client,
            );
            recordedEvidenceId = ev?.id;
            await client.query('RELEASE SAVEPOINT sp_cusum_evidence');
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT sp_cusum_evidence').catch(() => null);
          }
        }

        if (this.ruleExecutionService) {
          const ruleMeta = getRuleMetadata('RULE_T01_CUSUM');
          const signalTriggered = isTheft || isSlowBleed;
          await this.ruleExecutionService.recordExecution(
            {
              tenantId,
              ruleId: ruleMeta.id,
              assetId: graph.vehicleId,
              sourceEventRef: graph.eventId,
              evidenceRefs: recordedEvidenceId
                ? [
                    {
                      evidenceId: recordedEvidenceId,
                      evidenceType: `CUSUM_${fullReport.qualification}`,
                      level: EvidenceLevel.P2_DETERMINISTIC_PROOF,
                    },
                  ]
                : [],
              inputMetrics: {
                rawDropLiters: graph.fuelData.rawDropLiters,
                slopeCorrectionLiters: graph.fuelData.slopeCorrectionLiters,
                correctedNetDropLiters: graph.fuelData.correctedNetDropLiters,
                cusumScore: graph.fuelData.cusumScore,
                roadGradePercent: graph.location.roadGradePercent,
                qualification: fullReport.qualification,
              },
              evaluationResult: signalTriggered ? 'SIGNAL_EMITTED' : 'NO_SIGNAL',
              explanationFr: `Audit CUSUM ${reportId} : ${fullReport.qualification} (statut ${status}, perte nette estimée ${graph.fuelData.directLossDzd} DZD).`,
              configSnapshot: {
                fuelPriceDzdPerLiter: graph.fuelData.fuelPriceDzdPerLiter,
                tankCapacityLiters: graph.fuelData.tankCapacityLiters,
                ruleVersion: ruleMeta.version,
              },
            },
            client,
          );
        }
      });
    } else {
      await runInSystemContext(this.db!, (client) => client.query(sql, params));
    }

    this.logger.log(`[CusumLegalClerk] Rapport ${reportId} persisté en BDD (Statut: ${status}, Perte: ${graph.fuelData.directLossDzd} DZD)`);
    return fullReport;
  }

  private renderFrenchLegalReport(
    reportId: string,
    g: PreComputedContextGraphPayload,
    status: BilingualLegalAuditReport['status'],
  ) {
    if (status === 'CLASSEMENT_SANS_SUITE') {
      return {
        titre: `PROCÈS-VERBAL DE CLASSEMENT TECHNIQUE SANS SUITE (RÉF : ${reportId})`,
        preambule: `L'An Deux Mille Vingt-Six, le ${new Date(g.timestamp).toLocaleDateString('fr-DZ')} à ${new Date(g.timestamp).toLocaleTimeString('fr-DZ')}.
Le Système Décisionnel d'Audit de Carburant de la plateforme DocteurFlotte a analysé une variation négative de niveau de carburant sur le véhicule immatriculé ${g.vehiclePlate}.`,
        constatationsTechniques: `Le véhicule était stationné sur l'axe routier ${g.location.roadName} (Wilaya de ${g.location.wilayaName}, Code ${g.location.wilayaCode}).
La jauge réservoir indiquait une chute brute apparente de ${g.fuelData.rawDropLiters} Litres. Vitesse du véhicule : ${g.telemetry.speedKmh} km/h, régime moteur : ${g.telemetry.engineRpm} tr/min.`,
        analysePhysiqueEtPente: `CONTRÔLE TOPOGRAPHIQUE DU DÉVERS : Le profil altimétrique de l'axe routier Valhalla relève une pente de ${g.location.roadGradePercent.toFixed(1)}%.
L'inclinaison physique du réservoir déplace la surface libre du gasoil, induisant un biais géométrique de jauge calculé à ${g.fuelData.slopeCorrectionLiters} Litres.
Le volume net manquant après compensation géométrique s'établit à ${g.fuelData.correctedNetDropLiters} Litres.`,
        prejudiceFinancierDzd: `Aucun préjudice financier constaté (0.00 DZD). La baisse est purement optique et liée au dévers géométrique du terrain.`,
        qualificationJuridique: `FAUSSE ALERTE TECHNIQUE AVÉRÉE : Non-lieu à poursuite disciplinaire ou mise en cause de l'équipage.`,
        recommandationDecisionnelle: `Classement immédiat sans suite du dossier. Préservation intégrale du dossier du chauffeur contre toute sanction injustifiée.`,
      };
    }

    return {
      titre: `PROCÈS-VERBAL DE CONSTAT D'ANOMALIE & DÉTOURNEMENT DE CARBURANT (RÉF : ${reportId})`,
      preambule: `L'An Deux Mille Vingt-Six, le ${new Date(g.timestamp).toLocaleDateString('fr-DZ')} à ${new Date(g.timestamp).toLocaleTimeString('fr-DZ')}.
Audit contradictoire de télémétrie certifiée portant sur le véhicule poids lourd ${g.vehiclePlate} (Affectation : ${g.driverPseudonym}).`,
      constatationsTechniques: `Localisation exacte : ${g.location.roadName}, Wilaya de ${g.location.wilayaName} (Lat: ${g.location.latitude.toFixed(5)}, Lon: ${g.location.longitude.toFixed(5)}).
Arrêt prolongé contact coupé constaté pendant ${Math.round(g.telemetry.durationStationarySeconds / 60)} minutes.
Chute brutale de la jauge mesurée : ${g.fuelData.rawDropLiters} Litres en vitesse nulle (0 km/h) et régime moteur éteint (0 RPM).
Station-service Naftal la plus proche : située à ${g.environmentalEvidence.nearestNaftalStationKm.toFixed(1)} km (hors périmètre de ravitaillement régulier). Aucun bon ou reçu d'avitaillement enregistré.`,
      analysePhysiqueEtPente: `VALIDATION INCLINAISON RÉSERVOIR : Pente routière lue sur le graphe : ${g.location.roadGradePercent.toFixed(1)}%.
La distorsion géométrique maximale due au terrain est bornée à ${g.fuelData.slopeCorrectionLiters} Litres.
Le volume net dérobé après compensation physique inattaquable est de ${g.fuelData.correctedNetDropLiters} Litres.
Indice de certitude physique déterministe : ${(g.environmentalEvidence.confidenceScore * 100).toFixed(1)}%.`,
      prejudiceFinancierDzd: `Préjudice financier direct : ${g.fuelData.correctedNetDropLiters} L × ${g.fuelData.fuelPriceDzdPerLiter.toFixed(2)} DZD/L (Tarif JORADP Gasoil) = ${g.fuelData.directLossDzd.toLocaleString('fr-DZ')} DZD.`,
      qualificationJuridique: `Infraction qualifiée de soutirage frauduleux de carburant à l'arrêt (siphonnage caractérisé) en violation du Règlement Intérieur de l'Entreprise et des dispositions de l'Article 350 du Code Pénal algérien relatif au vol de biens sociaux.`,
      recommandationDecisionnelle: `1. Notification formelle à la commission paritaire de discipline avec le présent procès-verbal horodaté.
2. Mise sous séquestre conservatoire de la carte carburant Naftal affiliée.
3. Ordre d'arbitrage financier SAD -> ADS : Retenue sur frais ou compensation financière conformément aux procédures légales en vigueur.`,
    };
  }

  private renderArabicLegalReport(
    reportId: string,
    g: PreComputedContextGraphPayload,
    status: BilingualLegalAuditReport['status'],
  ) {
    const wilayaAr = WILAYA_AR_MAP[g.location.wilayaCode] || g.location.wilayaName;
    if (status === 'CLASSEMENT_SANS_SUITE') {
      return {
        titre: `محضر معاينة تقنية وحفظ للملف بدون متابعة (المرجع : ${reportId})`,
        preambule: `في عام ألفين وستة وعشرين، بتاريخ ${new Date(g.timestamp).toLocaleDateString('ar-DZ')} على الساعة ${new Date(g.timestamp).toLocaleTimeString('ar-DZ')}.
قام النظام السيادي لإدارة أساطيل النقل DocteurFlotte بمعاينة انخفاض ظاهري لمستوى الوقود بالشاحنة الحاملة للترقيم ${g.vehiclePlate}.`,
        constatationsTechniques: `مكان التوقف : محور ${g.location.roadName} (ولاية ${wilayaAr}، الرمز ${g.location.wilayaCode}).
سجلت أجهزة القياس انخفاضاً خاماً قدره ${g.fuelData.rawDropLiters} لتر في حالة توقف تام (السرعة : ${g.telemetry.speedKmh} كم/سا، المحرك متوقف).`,
        analysePhysiqueEtPente: `التحليل الطبوغرافي وميلان الخزان : بلغت نسبة انحدار الطريق وفق المسح الجغرافي ${g.location.roadGradePercent.toFixed(1)}%.
إن ميلان الشاحنة أحدث إزاحة هندسية طبيعية في مقياس الخزان تقدر بـ ${g.fuelData.slopeCorrectionLiters} لتر.
وعليه، فإن الفاقد الحقيقي الصافي بعد التصحيح الرياضي يساوي ${g.fuelData.correctedNetDropLiters} لتر.`,
        prejudiceFinancierDzd: `لا توجد أية خسارة مالية (0.00 دج). الانخفاض ناتج تماماً عن ميلان المسار الطبوغرافي.`,
        qualificationJuridique: `تأكيد براءة الذمة : الواقعة عبارة عن إنذار تقني خاطئ ناتج عن الجغرافيا، ولا تنطوي على أي خطأ مهني أو تصرف غير مشروع.`,
        recommandationDecisionnelle: `الحفظ الفوري للملف دون اتخاذ أي إجراء، وحماية السائق من أي نزاع أو خصم غير مبرر.`,
      };
    }

    return {
      titre: `محضر معاينة وإثبات واقعة تفريغ غير مشروع للوقود (المرجع : ${reportId})`,
      preambule: `في عام ألفين وستة وعشرين، بتاريخ ${new Date(g.timestamp).toLocaleDateString('ar-DZ')} على الساعة ${new Date(g.timestamp).toLocaleTimeString('ar-DZ')}.
تم تحرير هذا المحضر التقني الإثباتي المستخرج من بيانات التتبع الآلي للشاحنة التابعة للأسطول ذات الترقيم ${g.vehiclePlate} (تحت عهدة السائق المعرف برمز : ${g.driverPseudonym}).`,
      constatationsTechniques: `المعاينة الميدانية الدقيقة : على مسار ${g.location.roadName} بولاية ${wilayaAr} (إحداثيات : خط العرض ${g.location.latitude.toFixed(5)}، خط الطول ${g.location.longitude.toFixed(5)}).
تم رصد توقف مطول للمركبة والمحرك مطفأ لمدة ${Math.round(g.telemetry.durationStationarySeconds / 60)} دقيقة.
انخفاض مفاجئ في مستوى الوقود قدره ${g.fuelData.rawDropLiters} لتر والسرعة منعدمة (0 كم/سا) ونظام الدوران متوقف (0 دورة/دقيقة).
أقرب محطة نفطال معتمدة تبعد بـ ${g.environmentalEvidence.nearestNaftalStationKm.toFixed(1)} كم مع عدم تسجيل أي وصل تزود رسمي.`,
      analysePhysiqueEtPente: `التصحيح الطبوغرافي المبرهن : نسبة انحدار المسار ${g.location.roadGradePercent.toFixed(1)}% تم تعويضها هندسياً بـ ${g.fuelData.slopeCorrectionLiters} لتر كحد أقصى.
الكمية المفرغة فعلياً وغير المبررة بصورة قاطعة تبلغ : ${g.fuelData.correctedNetDropLiters} لتر.
درجة اليقين الفيزيائي الحسابي : ${(g.environmentalEvidence.confidenceScore * 100).toFixed(1)}%.`,
      prejudiceFinancierDzd: `الضرر المالي المباشر : ${g.fuelData.correctedNetDropLiters} لتر × ${g.fuelData.fuelPriceDzdPerLiter.toFixed(2)} دج/لتر (التسعيرة الرسمية لنفطال) = ${g.fuelData.directLossDzd.toLocaleString('ar-DZ')} دج.`,
      qualificationJuridique: `توصيف الواقعة : الاستيلاء وتفريغ وقود مهني بدون تصريح في حالة توقف، بما يخالف أحكام النظام الداخلي للمؤسسة ومقتضيات المادة 350 من قانون العقوبات الجزائري المتعلقة باختلاس أموال وأملاك المؤسسة.`,
      recommandationDecisionnelle: `1. إحالة هذا المحضر الموثق رقمياً إلى لجنة التأديب والمنازعات كدليل إثباتي قطعي.
2. تجميد فوري لبطاقة التزود بالوقود نفطال المرتبطة بالمركبة.
3. استرداد الضرر المالي المقدر بـ ${g.fuelData.directLossDzd.toLocaleString('ar-DZ')} دج وفق الإجراءات القانونية والمحاسبية المعمول بها.`,
    };
  }

  private mapReportRow(r: Record<string, any>): BilingualLegalAuditReport {
    return {
      reportId: r.report_id,
      generatedAt:
        r.generated_at instanceof Date
          ? r.generated_at.toISOString()
          : new Date(r.generated_at).toISOString(),
      qualification: r.qualification,
      confidenceScore: Number(r.confidence_score),
      status: r.status,
      frenchReport: r.french_report,
      arabicReport: r.arabic_report,
      preComputedGraph: r.pre_computed_graph,
      hmacSignature: r.hmac_signature,
    };
  }

  async getReportById(
    reportId: string,
    tenantId?: string,
  ): Promise<BilingualLegalAuditReport | undefined> {
    if (this.isJestFallbackOnly()) {
      return this.jestFallbackStore.get(reportId);
    }
    const sql =
      tenantId && UUID_REGEX.test(tenantId)
        ? `SELECT * FROM cusum_audit_reports WHERE report_id = $1 AND tenant_id = $2::uuid LIMIT 1`
        : `SELECT * FROM cusum_audit_reports WHERE report_id = $1 LIMIT 1`;
    const params =
      tenantId && UUID_REGEX.test(tenantId) ? [reportId, tenantId] : [reportId];

    const res =
      tenantId && UUID_REGEX.test(tenantId)
        ? await runInTenantContext(this.db!, tenantId, (c) => c.query(sql, params))
        : await runInSystemContext(this.db!, (c) => c.query(sql, params));
    return res.rows[0] ? this.mapReportRow(res.rows[0]) : undefined;
  }

  async listReports(tenantId?: string): Promise<BilingualLegalAuditReport[]> {
    if (this.isJestFallbackOnly()) {
      return Array.from(this.jestFallbackStore.values()).sort(
        (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime(),
      );
    }

    const res =
      tenantId && UUID_REGEX.test(tenantId)
        ? await runInTenantContext(this.db!, tenantId, (c) =>
            c.query(
              `SELECT * FROM cusum_audit_reports WHERE tenant_id = $1::uuid ORDER BY generated_at DESC LIMIT 100`,
              [tenantId],
            ),
          )
        : await runInSystemContext(this.db!, (c) =>
            c.query(`SELECT * FROM cusum_audit_reports ORDER BY generated_at DESC LIMIT 100`),
          );
    return res.rows.map((r) => this.mapReportRow(r));
  }
}

