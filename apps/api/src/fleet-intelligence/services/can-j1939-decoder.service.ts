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

  /**
   * Dictionnaire canonique multi-marques (agnostique constructeur) :
   * Normalise automatiquement les attributs issus de Traccar (200+ marques :
   * Ruptela, Queclink, CalAmp, Concox, Galileosky, Meitrack, Suntech, OsmAnd),
   * de flespi (can.*, obd.*) et des boîtiers Teltonika (io*).
   */
  private readonly UNIVERSAL_ATTRIBUTE_ALIASES: Record<string, [string, number]> = {
    // Traccar canonical attributes (multi-vendor)
    rpm: ['engineRpm', 1.0],
    obdRpm: ['obdEngineRpm', 1.0],
    coolantTemp: ['coolantTempC', 1.0],
    engineTemp: ['coolantTempC', 1.0],
    oilPressure: ['oilPressureKpa', 1.0],
    fuel: ['fuelLevelLiters', 1.0],
    fuelLevel: ['fuelLevelPct', 1.0],
    fuelUsed: ['fuelUsedTotalL', 1.0],
    fuelConsumption: ['fuelRateLPerHour', 1.0],
    odometer: ['odometerMeters', 1.0],
    totalDistance: ['odometerMeters', 1.0],
    hours: ['engineHoursSec', 0.001], // Traccar stocke souvent hours en ms
    engineLoad: ['engineLoadPct', 1.0],
    throttle: ['throttlePct', 1.0],
    obdSpeed: ['obdSpeedKmh', 1.0],
    power: ['batteryV', 1.0],
    battery: ['internalBatteryV', 1.0],
    batteryLevel: ['internalBatteryPct', 1.0],
    adblueLevel: ['defLevelPct', 1.0],
    temp1: ['dallasTemp1C', 1.0],
    temp2: ['dallasTemp2C', 1.0],
    // flespi canonical telemetry keys (multi-vendor)
    'can.engine.rpm': ['engineRpm', 1.0],
    'can.engine.coolant.temperature': ['coolantTempC', 1.0],
    'can.engine.oil.pressure': ['oilPressureKpa', 1.0],
    'can.engine.oil.temperature': ['oilTempC', 1.0],
    'can.fuel.level': ['fuelLevelPct', 1.0],
    'can.fuel.volume': ['fuelLevelLiters', 1.0],
    'can.fuel.consumed': ['fuelUsedTotalL', 1.0],
    'can.fuel.rate': ['fuelRateLPerHour', 1.0],
    'can.vehicle.mileage': ['odometerKm', 1.0],
    'can.engine.motorhours': ['engineHours', 1.0],
    'can.adblue.level': ['defLevelPct', 1.0],
    'obd.rpm': ['obdEngineRpm', 1.0],
    'obd.coolant.temperature': ['obdCoolantTempC', 1.0],
    'obd.engine.load': ['engineLoadPct', 1.0],
    'obd.fuel.level': ['obdFuelLevelPct', 1.0],
    'obd.speed': ['obdSpeedKmh', 1.0],
    'obd.dtc.count': ['dtcCount', 1.0],
    'obd.mil.status': ['milActive', 1.0],
  };

  /**
   * Enrichissement agnostique multi-marques (Traccar, flespi, Ruptela, Queclink,
   * Galileosky, Concox, OsmAnd, Teltonika).
   */
  enrichFromUniversalAttributes(attributes: Record<string, unknown>): {
    metrics: Record<string, number>;
    dtcs: string[];
    detectedProtocols: string[];
  } {
    const metrics: Record<string, number> = {};
    const dtcs: string[] = [];
    const protocols = new Set<string>();

    // 1. Attributs canoniques universels (Traccar / flespi / multi-marques)
    for (const [key, [metricName, scale]] of Object.entries(this.UNIVERSAL_ATTRIBUTE_ALIASES)) {
      if (attributes[key] !== undefined && attributes[key] !== null) {
        const raw = attributes[key];
        const num = typeof raw === 'boolean' ? (raw ? 1 : 0) : Number(raw);
        if (Number.isFinite(num)) {
          metrics[metricName] = Number((num * scale).toFixed(3));
          protocols.add(key.startsWith('can.') ? 'FLESPI_CAN' : key.startsWith('obd.') ? 'OBD2_CAN' : 'UNIVERSAL_TELEMATICS');
        }
      }
    }

    // 2. Fallback / complément Teltonika AVL IO uniquement si présents
    const teltonikaMetrics = this.enrichFromTeltonikaIo(attributes);
    if (Object.keys(teltonikaMetrics).length > 0) {
      protocols.add('TELTONIKA_AVL_IO');
      for (const [k, v] of Object.entries(teltonikaMetrics)) {
        if (metrics[k] === undefined) {
          metrics[k] = v;
        }
      }
    }

    // 3. Extraction universelle des codes défaut DTC (chaîne ou tableau)
    const rawDtcField = attributes.dtcs ?? attributes.dtc ?? attributes['obd.dtc'];
    if (Array.isArray(rawDtcField)) {
      for (const item of rawDtcField) {
        if (typeof item === 'string' && item.trim()) dtcs.push(item.trim().toUpperCase());
      }
    } else if (typeof rawDtcField === 'string' && rawDtcField.trim()) {
      for (const part of rawDtcField.split(/[,;\s]+/)) {
        if (part.trim()) dtcs.push(part.trim().toUpperCase());
      }
    }

    return {
      metrics,
      dtcs: Array.from(new Set(dtcs)),
      detectedProtocols: Array.from(protocols),
    };
  }

  /**
   * Décode nativement les trames OBD-II standard ISO 15765-4 / SAE J1979
   * (Mode 01 réponses 0x41 pour PIDs temps réel + Mode 03 réponses 0x43 pour DTC P/C/B/U).
   */
  decodeRawObd2Frame(hexPayload: string): {
    mode: 'MODE_01_LIVE' | 'MODE_03_DTC' | 'UNKNOWN';
    pidHex?: string;
    metrics: Record<string, number>;
    dtcs: string[];
  } {
    const cleanHex = hexPayload.replace(/[^0-9a-fA-F]/g, '');
    const bytes: number[] = [];
    for (let i = 0; i + 1 < cleanHex.length; i += 2) {
      bytes.push(parseInt(cleanHex.slice(i, i + 2), 16));
    }

    const metrics: Record<string, number> = {};
    const dtcs: string[] = [];
    if (bytes.length < 2) {
      return { mode: 'UNKNOWN', metrics, dtcs };
    }

    // Gestion optionnelle de l'octet de longueur PCI (ex: "04 41 0C 1A F8")
    const startIdx = bytes[0] <= 0x07 && (bytes[1] === 0x41 || bytes[1] === 0x43) ? 1 : 0;
    const service = bytes[startIdx];

    // Mode 01 (réponse 0x41) : données temps réel PID
    if (service === 0x41 && bytes.length >= startIdx + 3) {
      const pid = bytes[startIdx + 1];
      const A = bytes[startIdx + 2] ?? 0;
      const B = bytes[startIdx + 3] ?? 0;
      const pidHex = `0x${pid.toString(16).toUpperCase().padStart(2, '0')}`;

      switch (pid) {
        case 0x04: // Calculated engine load (%)
          metrics.engineLoadPct = Number(((A * 100) / 255).toFixed(1));
          break;
        case 0x05: // Engine coolant temperature (°C)
          metrics.obdCoolantTempC = A - 40;
          break;
        case 0x0c: // Engine speed (RPM)
          metrics.obdEngineRpm = Number((((A * 256) + B) / 4).toFixed(1));
          break;
        case 0x0d: // Vehicle speed (km/h)
          metrics.obdSpeedKmh = A;
          break;
        case 0x0f: // Intake air temperature (°C)
          metrics.intakeAirTempC = A - 40;
          break;
        case 0x10: // MAF air flow rate (g/s)
          metrics.mafGs = Number((((A * 256) + B) / 100).toFixed(2));
          break;
        case 0x11: // Throttle position (%)
          metrics.throttlePct = Number(((A * 100) / 255).toFixed(1));
          break;
        case 0x2f: // Fuel tank level input (%)
          metrics.obdFuelLevelPct = Number(((A * 100) / 255).toFixed(1));
          break;
        case 0x42: // Control module voltage (V)
          metrics.batteryV = Number((((A * 256) + B) / 1000).toFixed(2));
          break;
        case 0x5c: // Engine oil temperature (°C)
          metrics.oilTempC = A - 40;
          break;
        default:
          break;
      }

      return { mode: 'MODE_01_LIVE', pidHex, metrics, dtcs };
    }

    // Mode 03 (réponse 0x43) : codes défaut DTC (paires de 2 octets)
    if (service === 0x43) {
      const prefixes = ['P', 'C', 'B', 'U'];
      for (let i = startIdx + 1; i + 1 < bytes.length; i += 2) {
        const b1 = bytes[i];
        const b2 = bytes[i + 1];
        if (b1 === 0 && b2 === 0) continue;
        const prefix = prefixes[(b1 >> 6) & 0x03];
        const d1 = (b1 >> 4) & 0x03;
        const d2 = b1 & 0x0f;
        const d3 = (b2 >> 4) & 0x0f;
        const d4 = b2 & 0x0f;
        dtcs.push(`${prefix}${d1}${d2.toString(16).toUpperCase()}${d3.toString(16).toUpperCase()}${d4.toString(16).toUpperCase()}`);
      }
      return { mode: 'MODE_03_DTC', metrics, dtcs };
    }

    return { mode: 'UNKNOWN', metrics, dtcs };
  }
}
