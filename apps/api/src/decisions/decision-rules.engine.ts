import {
  Asset,
  AssetCategory,
  DecisionUrgency,
  MeterType,
} from '@docteurflotte/contracts';
import { Decimal, roundDzd } from '@docteurflotte/decision-engine';
import { getRuleMetadata, RuleFamily } from './rule-manifest';

export interface EvaluatedRecommendation {
  ruleId: string;
  ruleVersion: string;
  ruleFamily?: RuleFamily;
  minimumEvidenceLevel?: 'P1' | 'P2+P3' | 'P3' | 'P4' | 'P5';
  urgency: DecisionUrgency;
  title: string;
  description: string;
  estimatedActionCost: number;
  costInactionRisk: number;
  netExpectedSavings: number;
  confidenceScore: number;
  explanationDossier: {
    inputMetrics: Record<string, unknown>;
    economicHypotheses: Record<string, unknown>;
    potentialFailureModes: string[];
    mitigationAction: string;
  };
}

export interface DecisionEconomicRates {
  hourlyLaborRate?: number;
  inactionRiskMultiplier?: number;
  referenceFuelPricePerLiter?: number;
  preventiveNoticeThresholdPct?: number;
  defaultMaintenanceInterval?: number;
}

export class DecisionRulesEngine {
  /**
   * Évalue un actif opérationnel et produit des recommandations déterministes explicables.
   * Conforme à AGENTS.md (Section 5.4 & 8.1) : les identifiants et versions de règles
   * proviennent exclusivement du Rule Manifest canonique (`rule-manifest.ts`).
   */
  static evaluateAsset(
    asset: Asset,
    economicRates: DecisionEconomicRates = {},
  ): EvaluatedRecommendation | null {
    const hourlyRate = economicRates.hourlyLaborRate || 1500; // DZD/h par défaut si non paramétré
    const riskMultiplier = economicRates.inactionRiskMultiplier || 3.5;
    const preventiveThresholdPct = economicRates.preventiveNoticeThresholdPct ?? 85;
    const defaultInterval = economicRates.defaultMaintenanceInterval ?? 10000;

    const currentVal = Number(asset.currentMeterValue);
    const nextVal = asset.nextMaintenanceMeterValue ? Number(asset.nextMaintenanceMeterValue) : null;

    if (!nextVal) return null;

    // RÈGLE 1 : Échéance kilométrique ou horaire dépassée (Critique)
    if (currentVal >= nextVal) {
      const ruleMeta = getRuleMetadata('RULE-DEC-001');
      const deltaOverdue = currentVal - nextVal;
      const isOdometer = asset.primaryMeterType === MeterType.ODOMETER_KM;
      const unit = isOdometer ? 'km' : 'heures';

      // Chiffrage de l'intervention préventive programmée avec arithmétique exacte
      const estimatedLaborHours = asset.category === AssetCategory.HEAVY_TRUCK ? 4 : 2.5;
      const estimatedPartsCost = asset.category === AssetCategory.HEAVY_TRUCK ? 45000 : 25000;
      const estimatedActionCost = roundDzd(
        Decimal.from(estimatedPartsCost)
          .add(Decimal.from(estimatedLaborHours).mul(Decimal.from(hourlyRate)))
          .toNumber(),
      );

      // Évaluation du risque économique de l'inaction (panne en ligne)
      const penaltyCost = asset.category === AssetCategory.HEAVY_TRUCK ? 120000 : 60000;
      const costInactionRisk = roundDzd(
        Decimal.from(estimatedActionCost)
          .mul(Decimal.from(riskMultiplier))
          .add(Decimal.from(penaltyCost))
          .toNumber(),
      );
      const netExpectedSavings = roundDzd(
        Decimal.from(costInactionRisk).sub(Decimal.from(estimatedActionCost)).toNumber(),
      );

      return {
        ruleId: ruleMeta.id,
        ruleVersion: ruleMeta.version,
        ruleFamily: ruleMeta.family,
        minimumEvidenceLevel: ruleMeta.minimumEvidenceLevel,
        urgency: DecisionUrgency.CRITICAL,
        title: `Échéance de révision critique dépassée (+${deltaOverdue.toLocaleString()} ${unit})`,
        description: `Le compteur validé (${currentVal.toLocaleString()} ${unit}) a franchi le seuil d'intervention (${nextVal.toLocaleString()} ${unit}). Risque de casse composant majeur et immobilisation imprévue en exploitation.`,
        estimatedActionCost,
        costInactionRisk,
        netExpectedSavings,
        confidenceScore: 98,
        explanationDossier: {
          inputMetrics: {
            currentMeterValue: currentVal,
            nextMaintenanceMeterValue: nextVal,
            deltaOverdue,
            meterType: asset.primaryMeterType,
          },
          economicHypotheses: {
            hourlyLaborRateApplied: hourlyRate,
            estimatedLaborHours,
            estimatedPartsCost,
            inactionMultiplier: riskMultiplier,
            ruleVersion: ruleMeta.version,
          },
          potentialFailureModes: [
            'Casse turbocompresseur ou grippage paliers moteur',
            'Arrêt d exploitation non programmé en mission',
            'Frais de remorquage lourd et pénalités de retard client',
          ],
          mitigationAction: `Planifier immédiatement une vidange et révision générale atelier (${estimatedLaborHours}h MO).`,
        },
      };
    }

    // RÈGLE 2 : Préavis d'échéance proche (seuil configurable, 85% par défaut)
    const interval = asset.maintenanceIntervalValue
      ? Number(asset.maintenanceIntervalValue)
      : defaultInterval;
    const previousTarget = nextVal - interval;
    const progressPercent = Math.round(((currentVal - previousTarget) / interval) * 100);

    if (progressPercent >= preventiveThresholdPct) {
      const ruleMeta = getRuleMetadata('RULE-DEC-002');
      const remaining = nextVal - currentVal;
      const estimatedActionCost = roundDzd(
        Decimal.from(22000).add(Decimal.from(2).mul(Decimal.from(hourlyRate))).toNumber(),
      );
      const costInactionRisk = roundDzd(
        Decimal.from(estimatedActionCost).mul(Decimal.from(2.2)).toNumber(),
      );
      const netExpectedSavings = roundDzd(
        Decimal.from(costInactionRisk).sub(Decimal.from(estimatedActionCost)).toNumber(),
      );

      return {
        ruleId: ruleMeta.id,
        ruleVersion: ruleMeta.version,
        ruleFamily: ruleMeta.family,
        minimumEvidenceLevel: ruleMeta.minimumEvidenceLevel,
        urgency: DecisionUrgency.WARNING,
        title: `Préavis d'entretien préventif (${progressPercent}% de cycle atteint)`,
        description: `Il reste ${remaining.toLocaleString()} unités avant l'échéance de maintenance. Approvisionnement des pièces conseillé sous 7 jours ouvrés pour éviter l'arrêt imprévu.`,
        estimatedActionCost,
        costInactionRisk,
        netExpectedSavings,
        confidenceScore: 94,
        explanationDossier: {
          inputMetrics: {
            currentMeterValue: currentVal,
            nextMaintenanceMeterValue: nextVal,
            remainingUnits: remaining,
            progressPercentage: progressPercent,
            preventiveThresholdPct,
          },
          economicHypotheses: {
            hourlyLaborRateApplied: hourlyRate,
            safetyStockDays: 7,
            ruleVersion: ruleMeta.version,
          },
          potentialFailureModes: [
            'Rupture de stock consommables au franchissement du seuil',
            'Surcoût d approvisionnement en urgence',
          ],
          mitigationAction: 'Pré-commander les filtres et lubrifiants homologués.',
        },
      };
    }

    return null;
  }
}
