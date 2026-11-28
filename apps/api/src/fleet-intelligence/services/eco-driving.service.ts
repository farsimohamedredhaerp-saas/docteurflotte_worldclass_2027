import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  DriverEcoScore,
  DrivingSeverityLevel,
  EcoDrivingEvent,
  FleetEcoSummary,
} from '@docteurflotte/contracts';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class EcoDrivingService {
  private readonly logger = new Logger(EcoDrivingService.name);

  constructor(@Optional() private readonly databaseService?: DatabaseService) {}

  /**
   * Récupère le tarif de gasoil actuellement ACTIF depuis la table platform_fiscal_fuel_prices
   * synchronisée avec le moteur /admin/fiscal.
   * Si la base est inaccessible, repli sur la variable d'environnement ou signalement d'absence.
   */
  async getActiveDieselPrice(): Promise<{ priceDzd: number; officialReference: string }> {
    try {
      const pool = this.databaseService?.getPool();
      if (pool) {
        const res = await pool.query(
          `SELECT price_per_liter_dzd, official_reference_joradp
           FROM platform_fiscal_fuel_prices
           WHERE fuel_type = 'DIESEL_GASOIL' AND is_active = true
           ORDER BY effective_date DESC
           LIMIT 1`
        );
        if (res.rows && res.rows.length > 0) {
          return {
            priceDzd: Number(res.rows[0].price_per_liter_dzd),
            officialReference: res.rows[0].official_reference_joradp,
          };
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Impossible de requêter platform_fiscal_fuel_prices (${msg}), recherche du tarif dans la configuration d'environnement`
      );
    }

    const envPrice = process.env.DEFAULT_DIESEL_PRICE_DZD
      ? Number(process.env.DEFAULT_DIESEL_PRICE_DZD)
      : undefined;

    if (envPrice !== undefined && !isNaN(envPrice) && envPrice > 0) {
      return {
        priceDzd: envPrice,
        officialReference: process.env.DEFAULT_DIESEL_PRICE_REF || 'Configuration environnementale',
      };
    }

    return {
      priceDzd: 0,
      officialReference: 'Tarif non configuré (table platform_fiscal_fuel_prices requise)',
    };
  }

  // Débit de ralenti de référence (Mode 0 / Constructeur OEM)
  // Tracteur routier / Poids lourd : ~2.4 L/h, VUL : ~1.0 L/h, VL : ~0.7 L/h
  calculateIdlingFuel(
    idlingSeconds: number,
    assetCategory: string = 'HEAVY_TRUCK',
    unitPriceDzd: number = 0
  ): { liters: number; costDzd: number } {
    const hours = Math.max(0, idlingSeconds) / 3600;
    let ratePerHour = 2.4; // Défaut Poids Lourd
    if (assetCategory === 'VAN' || assetCategory === 'ROAD_VEHICLE') ratePerHour = 1.0;
    else if (assetCategory === 'LIGHT_VEHICLE') ratePerHour = 0.7;
    else if (assetCategory === 'CONSTRUCTION_EQUIP' || assetCategory === 'CONSTRUCTION_EQUIPMENT') ratePerHour = 2.8;
    else if (assetCategory === 'AGRI_TRACTOR') ratePerHour = 1.8;

    const liters = Math.round(hours * ratePerHour * 100) / 100;
    const costDzd = Math.round(liters * unitPriceDzd * 100) / 100;

    return { liters, costDzd };
  }

  calculateDriverScore(metrics: {
    distanceKm: number;
    operatingHours: number;
    idlingSeconds: number;
    harshAccelCount: number;
    harshBrakeCount: number;
    harshCornerCount: number;
    overspeedSeconds: number;
  }): { score100: number; level: DrivingSeverityLevel; suggestedBonusDzd: number } {
    const km = Math.max(1, metrics.distanceKm);
    
    // Taux d'incidents pour 100 km
    const accelRate = (metrics.harshAccelCount / km) * 100;
    const brakeRate = (metrics.harshBrakeCount / km) * 100;
    const cornerRate = (metrics.harshCornerCount / km) * 100;
    const overspeedMinutes = metrics.overspeedSeconds / 60;
    const idlingHours = metrics.idlingSeconds / 3600;

    // Calcul de pénalités normalisé
    let penalty = 0;
    penalty += Math.min(25, accelRate * 4);
    penalty += Math.min(30, brakeRate * 5);
    penalty += Math.min(15, cornerRate * 3);
    penalty += Math.min(20, (overspeedMinutes / km) * 50);
    penalty += Math.min(20, (idlingHours / Math.max(1, metrics.operatingHours)) * 40);

    const score100 = Math.max(0, Math.min(100, Math.round(100 - penalty)));

    let level = DrivingSeverityLevel.RISKY;
    let suggestedBonusDzd = 0;

    if (score100 >= 90) {
      level = DrivingSeverityLevel.EXCELLENT;
      suggestedBonusDzd = 15000; // 15 000 DA prime éco mensuelle
    } else if (score100 >= 75) {
      level = DrivingSeverityLevel.GOOD;
      suggestedBonusDzd = 8000; // 8 000 DA prime
    } else if (score100 >= 60) {
      level = DrivingSeverityLevel.MODERATE;
      suggestedBonusDzd = 0;
    }

    return { score100, level, suggestedBonusDzd };
  }

  async getFleetSummary(tenantId: string): Promise<FleetEcoSummary> {
    const { priceDzd: activeDieselPrice, officialReference } = await this.getActiveDieselPrice();

    if (!tenantId || !this.databaseService) {
      return {
        tenantId: tenantId || '',
        period: 'MONTH',
        totalFleetDistanceKm: 0,
        totalIdlingHours: 0,
        totalWastedFuelLiters: 0,
        totalFinancialLossDzd: 0,
        averageFleetScore: 0,
        potentialSavingsDzd: 0,
        activeFuelPriceDzd: activeDieselPrice,
        fuelPriceReference: officialReference,
        topDrivers: [],
        bottomDrivers: [],
      };
    }

    const rows = await this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query<{
        asset_id: string;
        asset_name: string;
        asset_code: string;
        asset_category: string;
        event_count: string | number;
        distance_km: string | number | null;
        operating_seconds: string | number | null;
        idling_seconds: string | number | null;
        overspeed_seconds: string | number | null;
        harsh_accel_count: string | number | null;
        harsh_brake_count: string | number | null;
        harsh_corner_count: string | number | null;
      }>(
        `WITH ordered_events AS (
           SELECT
             te.vehicle_id,
             te.time,
             te.engine_state,
             te.speed_kmh,
             te.odometer_km,
             te.harsh_event,
             LEAST(
               600,
               GREATEST(
                 0,
                 EXTRACT(EPOCH FROM (LEAD(te.time) OVER (PARTITION BY te.vehicle_id ORDER BY te.time) - te.time))
               )
             ) AS delta_sec
           FROM telemetry_events te
           WHERE te.tenant_id = $1
             AND te.time >= NOW() - INTERVAL '30 days'
         )
         SELECT
           a.id AS asset_id,
           TRIM(a.name) AS asset_name,
           TRIM(a.code) AS asset_code,
           a.category AS asset_category,
           COUNT(oe.time) AS event_count,
           COALESCE(GREATEST(0, MAX(oe.odometer_km) - MIN(oe.odometer_km)), 0) AS distance_km,
           COALESCE(SUM(CASE WHEN oe.engine_state IN ('ON', 'IDLE') THEN COALESCE(oe.delta_sec, 0) ELSE 0 END), 0) AS operating_seconds,
           COALESCE(SUM(CASE WHEN oe.engine_state = 'IDLE' THEN COALESCE(oe.delta_sec, 0) ELSE 0 END), 0) AS idling_seconds,
           COALESCE(SUM(CASE WHEN COALESCE(oe.speed_kmh, 0) > 95 THEN COALESCE(oe.delta_sec, 0) ELSE 0 END), 0) AS overspeed_seconds,
           COUNT(*) FILTER (WHERE oe.harsh_event IN ('HARSH_ACCEL', 'HARD_ACCEL')) AS harsh_accel_count,
           COUNT(*) FILTER (WHERE oe.harsh_event IN ('HARSH_BRAKE', 'HARD_BRAKE')) AS harsh_brake_count,
           COUNT(*) FILTER (WHERE oe.harsh_event IN ('HARSH_TURN', 'HARSH_CORNER', 'HARD_CORNER')) AS harsh_corner_count
         FROM assets a
         INNER JOIN ordered_events oe ON oe.vehicle_id = a.id
         WHERE a.tenant_id = $1
         GROUP BY a.id, a.name, a.code, a.category
         ORDER BY a.name ASC`,
        [tenantId],
      );
      return res.rows;
    });

    if (!rows || rows.length === 0) {
      return {
        tenantId,
        period: 'MONTH',
        totalFleetDistanceKm: 0,
        totalIdlingHours: 0,
        totalWastedFuelLiters: 0,
        totalFinancialLossDzd: 0,
        averageFleetScore: 0,
        potentialSavingsDzd: 0,
        activeFuelPriceDzd: activeDieselPrice,
        fuelPriceReference: officialReference,
        topDrivers: [],
        bottomDrivers: [],
      };
    }

    const driverScores: DriverEcoScore[] = rows.map((row) => {
      const distanceKm = Math.round(Number(row.distance_km || 0) * 10) / 10;
      const operatingHours = Math.round((Number(row.operating_seconds || 0) / 3600) * 10) / 10;
      const idlingSeconds = Number(row.idling_seconds || 0);
      const idlingHours = Math.round((idlingSeconds / 3600) * 10) / 10;
      const overspeedSeconds = Number(row.overspeed_seconds || 0);
      const harshAccelCount = Number(row.harsh_accel_count || 0);
      const harshBrakeCount = Number(row.harsh_brake_count || 0);
      const harshCornerCount = Number(row.harsh_corner_count || 0);

      const idlingCalc = this.calculateIdlingFuel(
        idlingSeconds,
        row.asset_category,
        activeDieselPrice,
      );
      const scoreCalc = this.calculateDriverScore({
        distanceKm,
        operatingHours,
        idlingSeconds,
        harshAccelCount,
        harshBrakeCount,
        harshCornerCount,
        overspeedSeconds,
      });

      const labelParts = [row.asset_code, row.asset_name].filter(Boolean);
      return {
        driverId: row.asset_id,
        driverName: labelParts.join(' • ') || row.asset_id,
        tenantId,
        score100: scoreCalc.score100,
        level: scoreCalc.level,
        totalDistanceKm: distanceKm,
        totalOperatingHours: operatingHours,
        idlingHours,
        idlingFuelLiters: idlingCalc.liters,
        idlingCostDzd: Math.round(idlingCalc.costDzd),
        harshAccelCount,
        harshBrakeCount,
        harshCornerCount,
        overspeedMinutes: Math.round(overspeedSeconds / 60),
        suggestedEcoBonusDzd: scoreCalc.suggestedBonusDzd,
        co2ExcessKg: Math.round(idlingCalc.liters * 2.64 * 10) / 10,
      };
    });

    driverScores.sort((a, b) => b.score100 - a.score100);

    const totalFleetDistanceKm =
      Math.round(driverScores.reduce((acc, d) => acc + d.totalDistanceKm, 0) * 10) / 10;
    const totalIdlingHours =
      Math.round(driverScores.reduce((acc, d) => acc + d.idlingHours, 0) * 10) / 10;
    const totalWastedFuelLiters =
      Math.round(driverScores.reduce((acc, d) => acc + d.idlingFuelLiters, 0) * 10) / 10;
    const totalFinancialLossDzd = Math.round(totalWastedFuelLiters * activeDieselPrice);
    const averageFleetScore = Math.round(
      driverScores.reduce((acc, d) => acc + d.score100, 0) / driverScores.length,
    );
    const potentialSavingsDzd = Math.round(totalFinancialLossDzd * 0.75);

    const splitIdx = Math.ceil(driverScores.length / 2);

    return {
      tenantId,
      period: 'MONTH',
      totalFleetDistanceKm,
      totalIdlingHours,
      totalWastedFuelLiters,
      totalFinancialLossDzd,
      averageFleetScore,
      potentialSavingsDzd,
      activeFuelPriceDzd: activeDieselPrice,
      fuelPriceReference: officialReference,
      topDrivers: driverScores.slice(0, splitIdx),
      bottomDrivers: driverScores.slice(splitIdx),
    };
  }
}
