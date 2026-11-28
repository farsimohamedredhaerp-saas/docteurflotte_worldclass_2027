import { NAFTAL_FUEL_PRICES_DZD } from '@docteurflotte/contracts';

export const CUSUM_PRESET_INCIDENTS = [
  {
    name: 'Cas 1 : Siphonnage Avéré RN1 Djelfa (Plateau Steppique)',
    description: 'Chute de 38.5 L à l’arrêt complet sur la RN1 (Pente 1.2%), sans ravitaillement Naftal.',
    payload: {
      eventId: 'EVT-CUSUM-DJELFA-RN1-LIVE',
      vehicleId: 'veh-actros-00412',
      vehiclePlate: '00412-116-17',
      driverPseudonym: 'CHAUFFEUR_DZ_M982',
      timestamp: new Date().toISOString(),
      location: {
        latitude: 34.6728,
        longitude: 3.2514,
        wilayaCode: 17,
        wilayaName: 'Djelfa',
        roadName: 'RN1 Axe Nord-Sud (Pk 298)',
        roadGradePercent: 1.2,
      },
      telemetry: {
        speedKmh: 0,
        engineRpm: 0,
        ignitionOn: false,
        idleHoursToday: 0.5,
        durationStationarySeconds: 2400,
      },
      fuelReading: {
        tankCapacityLiters: 450,
        rawLevelsLiters: [380.0, 375.0, 360.0, 341.5],
        tankLengthMeters: 1.8,
        sensorOffsetRatio: 0.25,
      },
      context: {
        nearestNaftalStationKm: 28.4,
        hasLegitimateFuelReceipt: false,
        fuelUnitPriceDzd: NAFTAL_FUEL_PRICES_DZD.GASOIL,
      },
    },
  },
  {
    name: 'Cas 2 : Fausse Alerte Dévers Topographique (Gorges de la Chiffa)',
    description: 'Baisse apparente de 22.0 L due à une forte pente routière de 11.5% dans les virages.',
    payload: {
      eventId: 'EVT-CUSUM-CHIFFA-RN1-SLOPE',
      vehicleId: 'veh-semi-00844',
      vehiclePlate: '00844-116-09',
      driverPseudonym: 'CHAUFFEUR_DZ_BLIDA',
      timestamp: new Date().toISOString(),
      location: {
        latitude: 36.3891,
        longitude: 2.7645,
        wilayaCode: 9,
        wilayaName: 'Blida',
        roadName: 'RN1 Traversée des Gorges de la Chiffa',
        roadGradePercent: 11.5,
      },
      telemetry: {
        speedKmh: 0,
        engineRpm: 0,
        ignitionOn: false,
        durationStationarySeconds: 600,
      },
      fuelReading: {
        tankCapacityLiters: 400,
        rawLevelsLiters: [300.0, 278.0],
        tankLengthMeters: 1.6,
        sensorOffsetRatio: 0.25,
      },
      context: {
        nearestNaftalStationKm: 12.0,
        hasLegitimateFuelReceipt: false,
        fuelUnitPriceDzd: NAFTAL_FUEL_PRICES_DZD.GASOIL,
      },
    },
  },
];

