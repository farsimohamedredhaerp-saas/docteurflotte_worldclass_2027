export type HwfaScenario = 'EXCAVATION_REELLE' | 'RALENTI_FORCÉ_FRAUDE';
export type SesScenario = 'CONFORME' | 'EMULATEUR_PIRATE' | 'EAU_PURE';
export type KmsoScenario = 'NOMINAL' | 'SOUS_GONFLE_CRITIQUE';
export type BepScenario = 'BONNE_CONDUITE_VOITH' | 'SURCHAUFFE_FREINS_PIED';
export type CsisScenario = 'MOTEUR_NEUF' | 'CYLINDRE_4_FUITE';

export function buildHwfaPayload(scenario: HwfaScenario) {
  return scenario === 'EXCAVATION_REELLE'
    ? {
        engineRpm: 1800,
        actualTorquePct: 84.0,
        fuelRateLh: 29.0,
        coolantTempC: 88.0,
        hydraulicTempC: 69.0,
        boostPressureKpa: 165.0,
        groundSpeedKmh: 0.0,
        durationSeconds: 3600,
        nominalMaxTorqueNm: 1650,
        nominalPowerKw: 230,
      }
    : {
        engineRpm: 1200,
        actualTorquePct: 18.0,
        fuelRateLh: 12.0,
        coolantTempC: 83.0,
        hydraulicTempC: 51.0,
        boostPressureKpa: 22.0,
        groundSpeedKmh: 0.0,
        durationSeconds: 7200,
        nominalMaxTorqueNm: 1650,
        nominalPowerKw: 230,
        hourlyRentalRateDzd: 6500,
      };
}

export function buildSesPayload(scenario: SesScenario) {
  if (scenario === 'CONFORME') {
    return {
      exhaustTempInC: 320.0,
      scrTempInC: 315.0,
      scrTempOutC: 313.9,
      defDosingRateGh: 550.0,
      defTankLevelPct: 75.0,
      defConcentrationPct: 32.5,
      fuelRateLh: 26.0,
      engineRpm: 1450,
      boostPressureKpa: 140.0,
      intakeTempC: 38.0,
      engineDisplacementLiters: 12.8,
    };
  }
  if (scenario === 'EMULATEUR_PIRATE') {
    return {
      exhaustTempInC: 340.0,
      scrTempInC: 338.0,
      scrTempOutC: 337.8,
      defDosingRateGh: 620.0,
      defTankLevelPct: 60.0,
      defConcentrationPct: 32.5,
      fuelRateLh: 28.0,
      engineRpm: 1500,
      boostPressureKpa: 155.0,
      intakeTempC: 40.0,
      engineDisplacementLiters: 12.8,
    };
  }
  return {
    exhaustTempInC: 330.0,
    scrTempInC: 325.0,
    scrTempOutC: 321.0,
    defDosingRateGh: 580.0,
    defTankLevelPct: 70.0,
    defConcentrationPct: 0.0,
    fuelRateLh: 27.0,
    engineRpm: 1480,
    boostPressureKpa: 145.0,
    intakeTempC: 39.0,
    engineDisplacementLiters: 12.8,
  };
}

export function buildKmsoPayload(scenario: KmsoScenario) {
  return {
    wheelSpeedFrontLeftKmh: 85.0,
    wheelSpeedFrontRightKmh: 85.0,
    wheelSpeedRearLeftKmh: scenario === 'SOUS_GONFLE_CRITIQUE' ? 86.4 : 85.1,
    wheelSpeedRearRightKmh: 85.0,
    yawRateDegS: 0.0,
    steeringAngleDeg: 0.0,
    lateralAccelG: 0.0,
    tireNominalRadiusMm: 535.0,
    nominalPressureBar: 8.5,
  };
}

export function buildBepPayload(scenario: BepScenario) {
  return scenario === 'SURCHAUFFE_FREINS_PIED'
    ? {
        totalVehicleMassKg: 44000,
        roadSlopePct: -7.0,
        groundSpeedKmh: 65.0,
        brakingDurationSeconds: 180,
        brakePressureBar: 4.5,
        retarderTorquePct: 5.0,
        ambientTempC: 38.0,
      }
    : {
        totalVehicleMassKg: 44000,
        roadSlopePct: -7.0,
        groundSpeedKmh: 65.0,
        brakingDurationSeconds: 180,
        brakePressureBar: 0.0,
        retarderTorquePct: 85.0,
        ambientTempC: 38.0,
      };
}

export function buildCsisPayload(scenario: CsisScenario) {
  const voltageCyl4Fault = [23.5, 17.8, 22.9, 17.6, 22.8, 17.7, 23.2, 21.4, 22.9, 17.6, 23.0, 17.7];
  const voltageNominal = [23.5, 17.8, 23.0, 17.6, 22.8, 17.7, 23.1, 17.6, 22.9, 17.5, 23.0, 17.6];
  return {
    crankingVoltageSamples: scenario === 'CYLINDRE_4_FUITE' ? voltageCyl4Fault : voltageNominal,
    sampleRateHz: 250,
    numberOfCylinders: 6,
    nominalBatteryVoltage: 24.0,
    batterySohPct: 92.0,
  };
}

