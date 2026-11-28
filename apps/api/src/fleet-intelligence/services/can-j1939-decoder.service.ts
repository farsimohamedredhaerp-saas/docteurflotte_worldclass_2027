import { Injectable } from '@nestjs/common';

@Injectable()
export class CanJ1939DecoderService {
  // Mapping des identifiants AVL IO Teltonika (FMB003/FMC003 OBD, FMB140/FMC650 CAN/FMS, FMB920)
  private readonly TELTONIKA_AVL_IO_MAP: Record<string, [string, number]> = {
    io24: ['canSpeedKmh', 1.0],
    io25: ['bleTemp1C', 0.01], // Sonde BLE Frigo 1
    io26: ['bleTemp2C', 0.01], // Sonde BLE Frigo 2
    io27: ['bleTemp3C', 0.01],
    io28: ['bleTemp4C', 0.01],
    io30: ['dtcCount', 1.0],
    io31: ['engineLoadPct', 1.0],
    io32: ['obdCoolantTempC', 1.0],
    io33: ['stftPct', 1.0],
    io36: ['obdEngineRpm', 1.0],
    io37: ['obdSpeedKmh', 1.0],
    io39: ['intakeAirTempC', 1.0],
    io40: ['mafGs', 0.01],
    io41: ['throttlePct', 1.0],
    io43: ['milActive', 1.0],
    io48: ['obdFuelLevelPct', 1.0],
    io66: ['batteryMv', 1.0],
    io67: ['internalBattMv', 1.0],
    io72: ['dallasTemp1C', 0.1],
    io73: ['dallasTemp2C', 0.1],
    io81: ['canSpeedKmh', 1.0],
    io82: ['oilPressureKpa', 1.0],
    io83: ['fuelUsedTotalL', 0.1],
    io84: ['fuelLevelLiters', 0.1],
    io85: ['engineRpm', 1.0],
    io87: ['odometerMeters', 1.0],
    io89: ['fuelLevelPct', 1.0],
    io90: ['doorStatus', 1.0],
    io102: ['engineHoursMin', 1.0],
    io103: ['engineLoadPct', 1.0],
    io104: ['axleWeight1Kg', 1.0],
    io105: ['axleWeight2Kg', 1.0],
    io106: ['axleWeightKg', 1.0],
    io107: ['fuelUsedL', 0.1],
    io113: ['internalBatteryPct', 1.0],
    io114: ['ambientTempC', 0.1],
    io115: ['coolantTempC', 0.1],
    io123: ['hydraulicOilTempC', 1.0],
    io127: ['defLevelPct', 1.0],
    io135: ['transmissionOilTempC', 1.0],
    io183: ['fuelRateLPerHour', 0.1],
    io199: ['tripOdometerMeters', 1.0],
    io201: ['llsFuelLevel1L', 1.0],
    io202: ['llsTemp1C', 1.0],
    io203: ['llsFuelLevel2L', 1.0],
    io239: ['ignitionFlag', 1.0],
    io240: ['movementFlag', 1.0],
    io241: ['gsmOperator', 1.0],
    io247: ['crashFlag', 1.0],
    io253: ['greenDrivingType', 1.0],
    io520: ['retarderTorquePct', 1.0],
  };

  enrichFromTeltonikaIo(attributes: Record<string, unknown>): Record<string, number> {
    const decoded: Record<string, number> = {};
    for (const [ioKey, [metricName, scale]] of Object.entries(this.TELTONIKA_AVL_IO_MAP)) {
      if (attributes[ioKey] !== undefined && attributes[ioKey] !== null) {
        const num = Number(attributes[ioKey]);
        if (Number.isFinite(num)) {
          decoded[metricName] = Number((num * scale).toFixed(3));
        }
      }
    }
    return decoded;
  }

  /**
   * Décode nativement via Buffer Node.js les trames hexadécimales SAE J1939
   * (Poids Lourds, Engins BTP/Mines, Citernes, Frigorifiques & Tracteurs Agricoles)
   */
  decodeRawJ1939Frames(rawHexFrames: Record<string, string>): {
    metrics: Record<string, number>;
    hasUnknownFrames: boolean;
  } {
    const metrics: Record<string, number> = {};
    let hasUnknownFrames = false;

    for (const [canIdStr, hexData] of Object.entries(rawHexFrames)) {
      try {
        const canId = parseInt(canIdStr, 16);
        const pf = (canId >> 16) & 0xff;
        const ps = (canId >> 8) & 0xff;
        const pgn = (pf << 8) + (pf >= 240 ? ps : 0);

        const cleanHex = hexData.replace(/\s+/g, '');
        const buf = Buffer.from(cleanHex, 'hex');
        if (buf.length < 8) continue;

        // PGN 61444 (0xF004) - EEC1 : Engine RPM (Bytes 4-5 LE) & Engine Load (Byte 3)
        if (pgn === 61444) {
          const rawRpm = buf.readUInt16LE(3);
          if (rawRpm !== 0xffff) metrics.engineRpm = Math.round(rawRpm * 0.125);
          if (buf[2] !== 0xff) metrics.engineLoadPct = buf[2] - 125;
        }
        // PGN 61445 (0xF005) - ETC2 : Current Gear (Byte 4 offset -125)
        else if (pgn === 61445) {
          if (buf[3] !== 0xff) metrics.currentGear = buf[3] - 125;
        }
        // PGN 65262 (0xFEEE) - ET1 : Coolant Temperature (Byte 1) & Engine Oil Temp (Bytes 3-4 LE)
        else if (pgn === 65262) {
          if (buf[0] !== 0xff) metrics.coolantTempC = buf[0] - 40;
          const rawOilTemp = buf.readUInt16LE(2);
          if (rawOilTemp !== 0xffff) {
            metrics.oilTempC = Number((rawOilTemp * 0.03125 - 273).toFixed(1));
          }
        }
        // PGN 65276 (0xFEFC) - Dash Display : Fuel Level % (Byte 2)
        else if (pgn === 65276) {
          if (buf[1] !== 0xff) metrics.fuelLevelPct = Number((buf[1] * 0.4).toFixed(1));
        }
        // PGN 65253 (0xFEE5) - Engine Hours (Bytes 1-4 LE)
        else if (pgn === 65253) {
          const rawHours = buf.readUInt32LE(0);
          if (rawHours !== 0xffffffff) metrics.engineHoursSec = Math.round(rawHours * 0.05 * 3600);
        }
        // PGN 65257 (0xFEE9) - Total Fuel Used (Bytes 5-8 LE)
        else if (pgn === 65257) {
          const rawFuel = buf.readUInt32LE(4);
          if (rawFuel !== 0xffffffff) metrics.fuelUsedTotalL = Number((rawFuel * 0.5).toFixed(2));
        }
        // PGN 65263 (0xFEEF) - Engine Fluid Level/Pressure (EFL_P) : Oil Pressure (Byte 4)
        else if (pgn === 65263) {
          const rawOil = buf[3];
          if (rawOil !== 0xff) metrics.oilPressureKpa = Number((rawOil * 4.0).toFixed(1));
        }
        // PGN 65266 (0xFEF2) - Fuel Economy (LFE) : Fuel Rate L/h (Bytes 1-2 LE)
        else if (pgn === 65266) {
          const rawRate = buf.readUInt16LE(0);
          if (rawRate !== 0xffff) metrics.fuelRateLPerHour = Number((rawRate * 0.05).toFixed(2));
        }
        // PGN 61440 (0xF000) - Electronic Retarder Controller 1 (ERC1) : Retarder Torque % (Byte 2)
        else if (pgn === 61440) {
          const rawRetarder = buf[1];
          if (rawRetarder !== 0xff) metrics.retarderTorquePct = rawRetarder - 125;
        }
        // PGN 65258 (0xFEEA) - Axle Weight (Bytes 3-4 LE)
        else if (pgn === 65258) {
          const rawAxleWeight = buf.readUInt16LE(2);
          if (rawAxleWeight !== 0xffff) metrics.axleWeightKg = Number((rawAxleWeight * 0.5).toFixed(1));
        }
        // PGN 65270 (0xFEF6) - IC1 : Turbo Boost Pressure (Byte 2 * 2 kPa) & Intake Manifold Temp (Byte 3 - 40)
        else if (pgn === 65270) {
          if (buf[1] !== 0xff) metrics.boostPressureKpa = Number((buf[1] * 2.0).toFixed(1));
          if (buf[2] !== 0xff) metrics.intakeManifoldTempC = buf[2] - 40;
        }
        // PGN 65110 (0xFE56) - AT1T1I : AdBlue / DEF Tank Level % (Byte 1 * 0.4)
        else if (pgn === 65110) {
          if (buf[0] !== 0xff) metrics.defLevelPct = Number((buf[0] * 0.4).toFixed(1));
        }
        // PGN 65198 (0xFEAE) - AIR1 : Brake Circuit 1 & 2 Air Supply Pressure (Bytes 3 & 4 * 8 kPa)
        else if (pgn === 65198) {
          if (buf[2] !== 0xff) metrics.brakeAirPressure1Kpa = Number((buf[2] * 8.0).toFixed(1));
          if (buf[3] !== 0xff) metrics.brakeAirPressure2Kpa = Number((buf[3] * 8.0).toFixed(1));
        }
        // PGN 65272 (0xFEF8) - TRF1 : Transmission Oil Temp (Bytes 5-6 LE)
        else if (pgn === 65272) {
          const rawTransTemp = buf.readUInt16LE(4);
          if (rawTransTemp !== 0xffff) {
            metrics.transmissionOilTempC = Number((rawTransTemp * 0.03125 - 273).toFixed(1));
          }
        }
        // PGN 65268 (0xFEF4) - TI1 : Tire Pressure (Byte 2 * 4 kPa) & Tire Temp (Bytes 3-4 LE)
        else if (pgn === 65268) {
          if (buf[1] !== 0xff) metrics.tirePressureKpa = Number((buf[1] * 4.0).toFixed(1));
          const rawTireTemp = buf.readUInt16LE(2);
          if (rawTireTemp !== 0xffff) {
            metrics.tireTempC = Number((rawTireTemp * 0.03125 - 273).toFixed(1));
          }
        }
        // PGN 64892 (0xFD7C) - DPFC1 : FAP Regeneration Status & Soot Load %
        else if (pgn === 64892) {
          if (buf[0] !== 0xff) metrics.dpfRegenActive = (buf[0] & 0x03) === 1 ? 1 : 0;
          if (buf[1] !== 0xff) metrics.dpfSootLoadPct = Number((buf[1] * 0.4).toFixed(1));
        } else {
          hasUnknownFrames = true;
        }
      } catch {
        hasUnknownFrames = true;
      }
    }

    return { metrics, hasUnknownFrames };
  }
}
