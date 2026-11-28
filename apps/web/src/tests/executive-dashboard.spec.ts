import { describe, it, expect } from 'vitest';
import { Asset, AssetCategory, AssetStatus, DataOrigin, MeterType } from '@docteurflotte/contracts';
import { mapAssetToFleetUnit } from '../components/dashboard/mappers/assetToFleetUnit';
import { FLEET_CONSTANTS, DASHBOARD_FILTERS } from '../lib/domain/fleet.constants';
import type { DecisionItem } from '../components/dashboard/types';

describe('ExecutiveDashboard — Modular Architecture & Telematics Honesty', () => {
  describe('Domain Constants & Rule Manifest Verification', () => {
    it('définit les constantes métier sans valeurs magiques arbitraires', () => {
      expect(FLEET_CONSTANTS.AVG_SAVINGS_DZD_PER_ASSET).toBe(35_000);
      expect(FLEET_CONSTANTS.ENGINE_HOURS_PER_KM).toBeCloseTo(1 / 45, 5);
      expect(FLEET_CONSTANTS.REFRESH_INTERVAL_MS).toBe(30_000);
      expect(FLEET_CONSTANTS.NOTIFICATION_TIMEOUT_MS).toBe(6_000);
    });

    it('fournit des filtres typés conformes aux catégories du contrat', () => {
      const filterIds = DASHBOARD_FILTERS.map((f) => f.id);
      expect(filterIds).toEqual(['ALL', 'PL', 'BTP', 'VL']);

      const plFilter = DASHBOARD_FILTERS.find((f) => f.id === 'PL');
      expect(plFilter?.assetCategories).toContain(AssetCategory.HEAVY_TRUCK);
      expect(plFilter?.assetCategories).toContain(AssetCategory.ROAD_VEHICLE);

      const btpFilter = DASHBOARD_FILTERS.find((f) => f.id === 'BTP');
      expect(btpFilter?.assetCategories).toContain(AssetCategory.CONSTRUCTION_EQUIPMENT);
      expect(btpFilter?.assetCategories).toContain(AssetCategory.INDUSTRIAL_MACHINE);
    });
  });

  describe('mapAssetToFleetUnit — Règle d’Honnêteté Télématique (AGENTS.md)', () => {
    const baseAsset: Asset = {
      id: 'asset-001',
      tenantId: 'tenant-dz',
      name: 'Camion Benne Actros',
      code: '00123-116-16',
      category: AssetCategory.HEAVY_TRUCK,
      brand: 'Mercedes-Benz',
      model: 'Actros 3340',
      status: AssetStatus.OPERATIONAL,
      dataOrigin: DataOrigin.USER_ENTRY,
      primaryMeterType: MeterType.ODOMETER_KM,
      currentMeterValue: 90000,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    it('ne doit PAS inventer de données télématiques (vitesse, régime, carburant) pour un actif sans flux temps réel', () => {
      const unit = mapAssetToFleetUnit(baseAsset, 0);

      // En mode déclaratif/manuel (Mode 0), la vitesse et le carburant doivent être nuls
      expect(unit.speedKmh).toBeNull();
      expect(unit.engineRpm).toBeNull();
      expect(unit.fuelLevelPercent).toBeNull();
      expect(unit.fuelLiters).toBeNull();

      // Le statut opérationnel ne doit pas être "MOTION" sans preuve télématique
      expect(unit.status).toBe('PARKED_OFF');
      expect(unit.lastPingTime).toBe('Mode Déclaratif');
    });

    it('calcule les heures moteur déterministes à partir de l’odomètre', () => {
      const unit = mapAssetToFleetUnit(baseAsset, 0);
      // 90 000 km / 45 km/h = 2 000 heures
      expect(unit.engineHours).toBe(2000);
      expect(unit.odometerKm).toBe(90000);
    });

    it('attribue le statut DTC_CRITICAL si l’actif requiert une maintenance ou est en panne', () => {
      const downAsset: Asset = {
        ...baseAsset,
        status: AssetStatus.MAINTENANCE_REQUIRED,
      };

      const unit = mapAssetToFleetUnit(downAsset, 0);
      expect(unit.status).toBe('DTC_CRITICAL');
      expect(unit.vhiHealthScore).toBeLessThan(50);
      expect(unit.preventiveDueText).toBe('RÉVISION REQUISE');
      expect(unit.preventiveIsUrgent).toBe(true);
      expect(unit.activeDtcCode).toBe('DTC-MNT-REQ');
    });

    it('mappe correctement les engins BTP selon le contrat', () => {
      const btpAsset: Asset = {
        ...baseAsset,
        id: 'asset-btp-002',
        code: 'ENG-320D-23',
        category: AssetCategory.CONSTRUCTION_EQUIPMENT,
        brand: 'Caterpillar',
        model: '320D',
      };

      const unit = mapAssetToFleetUnit(btpAsset, 1);
      expect(unit.category).toBe('CONSTRUCTION_BTP');
      expect(unit.categoryLabel).toBe('Engin BTP');
    });

    it('préserve les données télématiques authentiques si elles sont présentes sur l’actif', () => {
      const liveAsset = {
        ...baseAsset,
        dataOrigin: DataOrigin.TELEMATICS,
        currentSpeed: 74,
        engineRpm: 1420,
        fuelLevelPercent: 65,
        fuelLiters: 180,
        operationalStatus: 'MOTION',
        lastPingTime: '< 30s',
      } as unknown as Asset;

      const unit = mapAssetToFleetUnit(liveAsset, 0);
      expect(unit.speedKmh).toBe(74);
      expect(unit.engineRpm).toBe(1420);
      expect(unit.fuelLevelPercent).toBe(65);
      expect(unit.fuelLiters).toBe(180);
      expect(unit.status).toBe('MOTION');
      expect(unit.lastPingTime).toBe('< 30s');
    });
  });

  describe('Filtrage des Décisions — Séparation Typée & Rétrocompatibilité', () => {
    const mockDecisions: DecisionItem[] = [
      {
        id: 'DEC-01',
        assetId: 'PL-001',
        assetName: 'Scania R450',
        assetCategory: 'Poids Lourds',
        urgency: 'danger',
        anomalyTitle: 'Vidange dépassée',
        anomalyDescription: 'Risque turbo',
        costEstimate: '50 000 DA',
        costInactionEstimate: '300 000 DA',
        confidenceScore: 98,
        isDemo: true,
        telemetryDetails: { lastPing: '< 1m', ignition: 'ON', gpsFix: true, currentSpeed: 60 },
      },
      {
        id: 'DEC-02',
        assetId: 'BTP-001',
        assetName: 'CAT 320D',
        assetCategory: 'Engins BTP',
        urgency: 'warning',
        anomalyTitle: 'Filtre hydraulique',
        anomalyDescription: 'Seuil 500h',
        costEstimate: '40 000 DA',
        costInactionEstimate: '200 000 DA',
        confidenceScore: 95,
        isDemo: true,
        telemetryDetails: { lastPing: '< 2m', ignition: 'OFF', gpsFix: true, currentSpeed: 0 },
      },
      {
        id: 'DEC-03',
        assetId: 'VL-001',
        assetName: 'Hilux',
        assetCategory: 'Véhicules Légers',
        urgency: 'info',
        anomalyTitle: 'Géométrie',
        anomalyDescription: 'Usure asymétrique',
        costEstimate: '15 000 DA',
        costInactionEstimate: '80 000 DA',
        confidenceScore: 90,
        isDemo: true,
        telemetryDetails: { lastPing: '< 5m', ignition: 'OFF', gpsFix: true, currentSpeed: 0 },
      },
    ];

    it('filtre fidèlement les Poids Lourds via legacyCategoryNames ou enums', () => {
      const plFilter = DASHBOARD_FILTERS.find((f) => f.id === 'PL');
      const filtered = mockDecisions.filter(
        (d) => plFilter?.legacyCategoryNames?.includes(d.assetCategory)
      );
      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe('DEC-01');
    });

    it('filtre fidèlement les Engins BTP', () => {
      const btpFilter = DASHBOARD_FILTERS.find((f) => f.id === 'BTP');
      const filtered = mockDecisions.filter(
        (d) => btpFilter?.legacyCategoryNames?.includes(d.assetCategory)
      );
      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe('DEC-02');
    });

    it('filtre fidèlement les Véhicules Légers', () => {
      const vlFilter = DASHBOARD_FILTERS.find((f) => f.id === 'VL');
      const filtered = mockDecisions.filter(
        (d) => vlFilter?.legacyCategoryNames?.includes(d.assetCategory)
      );
      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe('DEC-03');
    });
  });
});

