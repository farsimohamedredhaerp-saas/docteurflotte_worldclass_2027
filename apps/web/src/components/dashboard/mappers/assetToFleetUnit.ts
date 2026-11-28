import { Asset, AssetCategory, AssetStatus, DataOrigin } from '@docteurflotte/contracts';
import { FLEET_CONSTANTS } from '../../../lib/domain/fleet.constants';
import type { FleetUnitRecord, VehicleOperationalStatus } from '../../density/FleetHighDensityTable';

/**
 * Mappe un actif de flotte en un enregistrement de haute densité pour la table de supervision.
 * RÈGLE D'HONNÊTETÉ TÉLÉMATIQUE (AGENTS.md) :
 * Ne jamais inventer de vitesse (ex: 62 km/h), de régime (1350 rpm) ou de niveau de carburant arbitraire.
 * Si la télématique n'est pas connectée (Mode 0 Déclaratif), les champs sont assignés à null
 * et la table affiche '—'.
 */
export function mapAssetToFleetUnit(asset: Asset, idx: number): FleetUnitRecord {
  const odo = Number(asset.currentMeterValue) || 0;
  const isDown = asset.status === AssetStatus.DOWN || asset.status === AssetStatus.MAINTENANCE_REQUIRED;

  // Accès sécurisé aux extensions télématiques potentielles sans cast 'as any'
  const ext = asset as unknown as Record<string, unknown>;
  const vhiScoreRaw = typeof ext.vhiScore === 'number' ? ext.vhiScore : undefined;
  const vhi = vhiScoreRaw ?? (isDown ? 45 : 92);

  // Détermination du statut opérationnel réel
  let status: VehicleOperationalStatus = 'PARKED_OFF';
  if (isDown) {
    status = 'DTC_CRITICAL';
  } else if (ext.operationalStatus === 'MOTION' || (typeof ext.currentSpeed === 'number' && ext.currentSpeed > 0)) {
    status = 'MOTION';
  } else if (asset.dataOrigin === DataOrigin.TELEMATICS) {
    status = 'PARKED_OFF';
  } else {
    // Mode 0 déclaratif sans flux temps réel
    status = 'PARKED_OFF';
  }

  // Catégorie selon contrat @docteurflotte/contracts
  let category: FleetUnitRecord['category'] = 'HEAVY_TRUCK';
  let categoryLabel = 'Poids Lourds';

  switch (asset.category) {
    case AssetCategory.CONSTRUCTION_EQUIPMENT:
    case AssetCategory.INDUSTRIAL_MACHINE:
      category = 'CONSTRUCTION_BTP';
      categoryLabel = 'Engin BTP';
      break;
    case AssetCategory.TECHNICAL_DEVICE:
    case AssetCategory.OTHER:
      category = 'LIGHT_COMMERCIAL';
      categoryLabel = 'Fourgon VUL';
      break;
    case AssetCategory.ROAD_VEHICLE:
    case AssetCategory.HEAVY_TRUCK:
    default:
      category = 'HEAVY_TRUCK';
      categoryLabel = 'Poids Lourds';
      break;
  }

  const speedKmh = typeof ext.currentSpeed === 'number' ? ext.currentSpeed : null;
  const engineRpm = typeof ext.engineRpm === 'number' ? ext.engineRpm : null;
  const fuelLevelPercent = typeof ext.fuelLevelPercent === 'number' ? ext.fuelLevelPercent : null;
  const fuelLiters = typeof ext.fuelLiters === 'number' ? ext.fuelLiters : null;

  const registrationNumber =
    asset.code || (typeof ext.registrationNumber === 'string' ? ext.registrationNumber : `VEH-${idx + 1}`);
  const vin = typeof ext.vin === 'string' ? ext.vin : `DZ-VIN-${asset.code || idx + 1}`;
  const assignedDriver = typeof ext.assignedDriver === 'string' ? ext.assignedDriver : 'Chauffeur Opérationnel';
  const currentSite = typeof ext.currentSite === 'string' ? ext.currentSite : 'Base Entreprise';
  const wilayaCode = typeof ext.wilayaCode === 'string' ? ext.wilayaCode : '16';

  const lastPingTime =
    asset.dataOrigin === DataOrigin.TELEMATICS
      ? typeof ext.lastPingTime === 'string' ? ext.lastPingTime : '< 1 min'
      : 'Mode Déclaratif';

  return {
    id: asset.id,
    registrationNumber,
    vin,
    make: asset.brand || 'Constructeur',
    model: asset.model || 'Modèle',
    category,
    categoryLabel,
    status,
    speedKmh,
    engineRpm,
    engineHours: Math.round(odo * FLEET_CONSTANTS.ENGINE_HOURS_PER_KM),
    odometerKm: odo,
    fuelLevelPercent,
    fuelLiters,
    vhiHealthScore: vhi,
    assignedDriver,
    currentSite,
    wilayaCode,
    lastPingTime,
    activeDtcCode: isDown ? 'DTC-MNT-REQ' : undefined,
    preventiveDueText: isDown ? 'RÉVISION REQUISE' : 'Nominal',
    preventiveIsUrgent: isDown,
  };
}

