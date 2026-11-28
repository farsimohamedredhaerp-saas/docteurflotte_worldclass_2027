import { Injectable } from '@nestjs/common';
import { CanJ1939DecoderService } from './can-j1939-decoder.service';
import {
  CanonicalTelemetryEvent,
  EngineStateEnum,
  IngestionSource,
  Mode0EventType,
  Mode0VirtualIngestionDto,
  TraccarWebhookRequestDto,
} from '../dto/telemetry-ingestion.dto';

@Injectable()
export class TelemetryNormalizerService {
  private readonly KNOTS_TO_KMH = 1.852;

  constructor(private readonly canDecoder: CanJ1939DecoderService) {}

  deriveEngineState(ignitionOn: boolean, rpm: number | null, speedKmh: number): EngineStateEnum {
    if (!ignitionOn && (rpm === null || rpm < 150)) {
      return EngineStateEnum.OFF;
    }
    if (speedKmh < 2.5 && (ignitionOn || (rpm !== null && rpm >= 400))) {
      return EngineStateEnum.IDLE;
    }
    return EngineStateEnum.ON;
  }

  /**
   * 1. Normalisation du Webhook primaire Traccar + Décodage J1939 local
   */
  fromTraccarWebhook(
    payload: TraccarWebhookRequestDto,
    tenantId: string,
    vehicleId: string,
  ): CanonicalTelemetryEvent {
    const pos = payload.position;
    if (!pos) {
      throw new Error('Traccar position payload is required for telemetry normalization.');
    }
    const attrs = pos.attributes || {};

    const ioDecoded = this.canDecoder.enrichFromTeltonikaIo(attrs);
    let j1939Decoded: Record<string, number> = {};
    let needsFlespi = false;

    if (attrs.j1939_raw && typeof attrs.j1939_raw === 'object') {
      const res = this.canDecoder.decodeRawJ1939Frames(attrs.j1939_raw as Record<string, string>);
      j1939Decoded = res.metrics;
      needsFlespi = res.hasUnknownFrames;
    } else if (attrs.raw && !attrs.obdOdometer && Object.keys(ioDecoded).length === 0) {
      needsFlespi = true;
    }

    const speedKmh =
      ioDecoded.canSpeedKmh ??
      ioDecoded.obdSpeedKmh ??
      Number(((pos.speed || 0) * this.KNOTS_TO_KMH).toFixed(2));

    let ignition = Boolean(attrs.ignition ?? (ioDecoded.ignitionFlag === 1));
    const rpmRaw =
      j1939Decoded.engineRpm ?? ioDecoded.engineRpm ?? ioDecoded.obdEngineRpm ?? attrs.rpm;
    const rpm = rpmRaw !== undefined && rpmRaw !== null ? Math.round(Number(rpmRaw)) : null;
    if (rpm && rpm > 400) ignition = true;

    const engineState = this.deriveEngineState(ignition, rpm, speedKmh);

    const odomMeters = attrs.obdOdometer ?? ioDecoded.odometerMeters ?? attrs.totalDistance;
    const odometerKm =
      odomMeters !== undefined && odomMeters !== null
        ? Number((Number(odomMeters) / 1000.0).toFixed(3))
        : null;

    let hoursSec: number | null = j1939Decoded.engineHoursSec ?? null;
    if (hoursSec === null) {
      if (attrs.hours !== undefined && attrs.hours !== null) {
        hoursSec = Math.round(Number(attrs.hours) / 1000.0);
      } else if (ioDecoded.engineHoursMin !== undefined) {
        hoursSec = Math.round(ioDecoded.engineHoursMin * 60);
      }
    }

    let battMv: number | null = ioDecoded.batteryMv ?? null;
    if (battMv === null && attrs.power !== undefined) {
      battMv = Math.round(Number(attrs.power) * 1000.0);
    }

    const coolantC =
      j1939Decoded.coolantTempC ??
      ioDecoded.coolantTempC ??
      ioDecoded.obdCoolantTempC ??
      attrs.coolantTemp ??
      null;
    const fuelPct =
      j1939Decoded.fuelLevelPct ??
      ioDecoded.fuelLevelPct ??
      ioDecoded.obdFuelLevelPct ??
      attrs.fuel ??
      null;
    const fuelUsedL =
      j1939Decoded.fuelUsedTotalL ??
      ioDecoded.fuelUsedTotalL ??
      ioDecoded.fuelUsedL ??
      attrs.fuelUsed ??
      null;

    const alarm = String(attrs.alarm || '').toLowerCase();
    const harshMap: Record<string, string> = {
      hardbraking: 'HARSH_BRAKE',
      hardacceleration: 'HARSH_ACCEL',
      hardcornering: 'HARSH_TURN',
      accident: 'CRASH',
    };

    const dtcs: string[] = Array.isArray(attrs.dtcs)
      ? attrs.dtcs.map(String)
      : typeof attrs.dtcs === 'string' && attrs.dtcs.length > 0
        ? attrs.dtcs.split(',')
        : [];

    const extraIot: Record<string, unknown> = {};
    for (const k of [
      'bleTemp1C',
      'bleTemp2C',
      'bleTemp3C',
      'bleTemp4C',
      'dallasTemp1C',
      'dallasTemp2C',
      'fuelLevelLiters',
      'llsFuelLevel1L',
      'llsFuelLevel2L',
      'llsTemp1C',
      'throttlePct',
      'mafGs',
      'stftPct',
      'intakeAirTempC',
      'milActive',
      'hydraulicOilTempC',
      'transmissionOilTempC',
      'axleWeight1Kg',
      'axleWeight2Kg',
      'internalBatteryPct',
      'doorStatus',
      'dtcCount',
    ]) {
      if (ioDecoded[k] !== undefined) extraIot[k] = ioDecoded[k];
    }
    for (const k of [
      'oilTempC',
      'boostPressureKpa',
      'intakeManifoldTempC',
      'brakeAirPressure1Kpa',
      'brakeAirPressure2Kpa',
      'currentGear',
      'transmissionOilTempC',
      'tirePressureKpa',
      'tireTempC',
      'dpfRegenActive',
      'dpfSootLoadPct',
    ]) {
      if (j1939Decoded[k] !== undefined) extraIot[k] = j1939Decoded[k];
    }
    if (attrs.sat !== undefined) extraIot.satellitesCount = Number(attrs.sat);
    if (attrs.hdop !== undefined) extraIot.hdop = Number(attrs.hdop);
    if (attrs.rssi !== undefined) extraIot.gsmSignalLevel = Number(attrs.rssi);
    if (attrs.vin) extraIot.vin = String(attrs.vin);

    const defLevelVal =
      j1939Decoded.defLevelPct ?? ioDecoded.defLevelPct ?? attrs.adBlue ?? null;
    const axleWeightVal =
      j1939Decoded.axleWeightKg ?? ioDecoded.axleWeightKg ?? attrs.axleWeight ?? null;
    const ambientTempVal =
      ioDecoded.ambientTempC ?? (attrs.ambientTemp !== undefined ? Number(attrs.ambientTemp) : null);

    return {
      time: new Date(pos.fixTime).toISOString(),
      tenantId,
      vehicleId,
      deviceImei: payload.device.uniqueId,
      sourceProvider: IngestionSource.TRACCAR,
      latitude: pos.latitude,
      longitude: pos.longitude,
      altitudeM: pos.altitude ?? 0,
      speedKmh,
      headingDeg: pos.course ?? 0,
      ignitionOn: ignition,
      engineState,
      odometerKm,
      engineHoursSec: hoursSec,
      engineRpm: rpm,
      engineLoadPct:
        j1939Decoded.engineLoadPct ??
        ioDecoded.engineLoadPct ??
        (attrs.engineLoad !== undefined ? Number(attrs.engineLoad) : null),
      coolantTempC: coolantC !== null ? Number(coolantC) : null,
      ambientTempC: ambientTempVal !== null ? Number(ambientTempVal) : null,
      batteryMv: battMv,
      fuelLevelPct: fuelPct !== null ? Number(fuelPct) : null,
      fuelUsedTotalL: fuelUsedL !== null ? Number(fuelUsedL) : null,
      defLevelPct: defLevelVal !== null ? Number(defLevelVal) : null,
      oilPressureKpa: j1939Decoded.oilPressureKpa ?? ioDecoded.oilPressureKpa ?? (attrs.oilPressure !== undefined ? Number(attrs.oilPressure) : null),
      fuelRateLPerHour: j1939Decoded.fuelRateLPerHour ?? ioDecoded.fuelRateLPerHour ?? (attrs.fuelRate !== undefined ? Number(attrs.fuelRate) : null),
      retarderTorquePct: j1939Decoded.retarderTorquePct ?? ioDecoded.retarderTorquePct ?? null,
      axleWeightKg: axleWeightVal !== null ? Number(axleWeightVal) : null,
      ptoEngaged: Boolean(attrs.pto || attrs.in1),
      harshEvent: harshMap[alarm] ?? (ioDecoded.crashFlag ? 'CRASH' : null),
      dtcCodes: dtcs,
      extraIotSensors: extraIot,
      needsFlespiFailover: needsFlespi,
    };
  }

  private parseFiniteNumber(val: unknown): number | null {
    if (val === undefined || val === null || val === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }

  private parseBooleanSignal(val: unknown): boolean | null {
    if (val === undefined || val === null) return null;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val !== 0;
    if (typeof val === 'string') {
      const normalized = val.trim().toLowerCase();
      if (normalized === 'true' || normalized === '1' || normalized === 'on') return true;
      if (normalized === 'false' || normalized === '0' || normalized === 'off') return false;
    }
    return null;
  }

  extractFlespiImei(msg: Record<string, unknown>): string {
    const raw = msg.ident ?? msg['device.ident'] ?? msg['device.imei'];
    return raw !== undefined && raw !== null ? String(raw).trim() : '';
  }

  validateFlespiMessage(msg: Record<string, unknown>): { valid: boolean; reason?: string } {
    const imei = this.extractFlespiImei(msg);
    if (!imei || imei.length < 3 || imei.length > 64) {
      return { valid: false, reason: 'MISSING_OR_INVALID_IMEI' };
    }

    if (msg['position.valid'] === false) {
      return { valid: false, reason: 'POSITION_MARKED_INVALID' };
    }

    const lat = this.parseFiniteNumber(msg['position.latitude']);
    const lon = this.parseFiniteNumber(msg['position.longitude']);
    if (lat === null || lon === null) {
      return { valid: false, reason: 'MISSING_GPS_COORDINATES' };
    }
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180 || (lat === 0 && lon === 0)) {
      return { valid: false, reason: 'OUT_OF_BOUNDS_GPS' };
    }

    const speed = this.parseFiniteNumber(msg['position.speed']);
    if (speed !== null && (speed < 0 || speed > 260)) {
      return { valid: false, reason: 'IMPOSSIBLE_SPEED' };
    }

    const rawTs = this.parseFiniteNumber(msg.timestamp ?? msg['server.timestamp']);
    if (rawTs !== null) {
      const tsMs = rawTs > 1e12 ? rawTs : rawTs * 1000;
      const minTs = Date.UTC(2020, 0, 1);
      const maxTs = Date.now() + 5 * 60 * 1000;
      if (!Number.isFinite(tsMs) || tsMs < minTs || tsMs > maxTs) {
        return { valid: false, reason: 'INVALID_TIMESTAMP_WINDOW' };
      }
    }

    return { valid: true };
  }

  /**
   * 2. Normalisation du Flux HTTP Stream Flespi (Conforme Loi Algérienne 18-07)
   * Supporte les trames GNSS standard (Teltonika, Queclink, Ruptela, GT06) et CAN/OBD/J1939.
   */
  fromFlespiMessage(
    msg: Record<string, unknown>,
    tenantId: string,
    vehicleId: string,
  ): CanonicalTelemetryEvent {
    const rawTs = this.parseFiniteNumber(msg.timestamp ?? msg['server.timestamp']);
    const tsMs = rawTs !== null ? (rawTs > 1e12 ? rawTs : rawTs * 1000) : Date.now();
    const eventTime = new Date(tsMs).toISOString();

    const imei = this.extractFlespiImei(msg) || 'UNKNOWN_IMEI';
    const speedKmh = Math.max(0, this.parseFiniteNumber(msg['position.speed']) ?? 0);

    const ignitionExplicit = this.parseBooleanSignal(msg['engine.ignition.status']);
    const din1 = this.parseBooleanSignal(msg['din.1']);
    let ignition = ignitionExplicit ?? din1 ?? false;

    const rpmVal = this.parseFiniteNumber(
      msg['can.engine.rpm'] ?? msg['can.engine.rpm.1'] ?? msg['engine.rpm'] ?? msg['obd.engine.rpm'],
    );
    const rpm = rpmVal !== null ? Math.round(rpmVal) : null;
    if (rpm !== null && rpm > 400) {
      ignition = true;
    }

    const engineState = this.deriveEngineState(ignition, rpm, speedKmh);

    const mileageKm = this.parseFiniteNumber(
      msg['can.vehicle.mileage'] ??
        msg['vehicle.mileage'] ??
        msg['total.mileage'] ??
        msg['total.trip.mileage'] ??
        msg.mileage,
    );
    const motorhoursH = this.parseFiniteNumber(
      msg['can.engine.motorhours'] ?? msg['engine.motorhours'],
    );
    const engineHoursSec = motorhoursH !== null ? Math.round(motorhoursH * 3600) : null;

    const extVoltageV = this.parseFiniteNumber(
      msg['external.powersource.voltage'] ?? msg['power.voltage'] ?? msg['battery.voltage'],
    );
    const batteryMv = extVoltageV !== null ? Math.round(extVoltageV * 1000) : null;

    const engineLoad = this.parseFiniteNumber(
      msg['can.engine.load'] ?? msg['obd.engine.load'] ?? msg['engine.load'],
    );
    const coolantTemp = this.parseFiniteNumber(
      msg['can.engine.coolant.temperature'] ??
        msg['obd.coolant.temperature'] ??
        msg['engine.coolant.temperature'],
    );
    const ambientTemp = this.parseFiniteNumber(
      msg['can.ambient.air.temperature'] ?? msg['ambient.air.temperature'],
    );
    const fuelLevel = this.parseFiniteNumber(
      msg['can.fuel.level'] ?? msg['fuel.level'] ?? msg['lls.level.1'],
    );
    const fuelConsumed = this.parseFiniteNumber(
      msg['can.fuel.consumed'] ?? msg['fuel.consumed'] ?? msg['total.fuel.consumed'],
    );
    const adblueLevel = this.parseFiniteNumber(msg['can.adblue.level'] ?? msg['adblue.level']);
    const oilPressure = this.parseFiniteNumber(
      msg['can.engine.oil.pressure'] ?? msg['engine.oil.pressure'],
    );
    const fuelRate = this.parseFiniteNumber(msg['can.fuel.rate'] ?? msg['fuel.rate']);
    const retarderTorque = this.parseFiniteNumber(msg['can.retarder.torque']);

    const rawDtcs = msg['can.dtc'] ?? msg['obd.dtc'];
    const dtcCodes: string[] = Array.isArray(rawDtcs)
      ? rawDtcs
          .map((item) => {
            if (typeof item === 'string') return item.trim();
            if (item && typeof item === 'object' && 'code' in item) {
              return String((item as Record<string, unknown>).code).trim();
            }
            return String(item).trim();
          })
          .filter(Boolean)
      : typeof rawDtcs === 'string' && rawDtcs.trim().length > 0
        ? rawDtcs.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

    let harshEvent: string | null = null;
    if (msg['crash.event']) harshEvent = 'CRASH';
    else if (msg['harsh.braking.event']) harshEvent = 'HARSH_BRAKE';
    else if (msg['harsh.acceleration.event']) harshEvent = 'HARSH_ACCEL';
    else if (msg['harsh.cornering.event']) harshEvent = 'HARSH_TURN';

    const extraIot: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(msg)) {
      if (
        k.startsWith('ble.sensor.') ||
        k.startsWith('refrigerator.') ||
        k.startsWith('sensor.temperature.') ||
        k.startsWith('sensor.humidity.') ||
        k.startsWith('tpms.') ||
        k.startsWith('lls.')
      ) {
        extraIot[k] = v;
      }
    }
    const satellites = this.parseFiniteNumber(msg['position.satellites']);
    const hdop = this.parseFiniteNumber(msg['position.hdop']);
    const gsmSignal = this.parseFiniteNumber(msg['gsm.signal.level'] ?? msg['gsm.signal.dbm']);
    const internalBattPct = this.parseFiniteNumber(msg['battery.level']);
    if (satellites !== null) extraIot.satellitesCount = Math.round(satellites);
    if (hdop !== null) extraIot.hdop = hdop;
    if (gsmSignal !== null) extraIot.gsmSignalLevel = gsmSignal;
    if (internalBattPct !== null) extraIot.internalBatteryPct = internalBattPct;

    // Signaux multi-métiers (OBD-II LCV, J1939 Poids Lourds, BTP Hydraulique, Reefer, TMD-ADR)
    const canMappings: Array<[string, string[]]> = [
      ['engineTorquePct', ['can.engine.torque', 'engine.torque']],
      ['oilTempC', ['can.engine.oil.temperature', 'engine.oil.temperature']],
      ['boostPressureKpa', ['can.intake.manifold.pressure', 'obd.map', 'can.turbo.pressure']],
      ['intakeManifoldTempC', ['can.intake.air.temperature', 'obd.intake.air.temperature']],
      ['mafGs', ['obd.maf']],
      ['throttlePct', ['obd.throttle.position', 'can.throttle.position']],
      ['railPressureKpa', ['obd.fuel.rail.pressure', 'can.fuel.rail.pressure']],
      ['stftPct', ['obd.stft']],
      ['ltftPct', ['obd.ltft']],
      ['currentGear', ['can.transmission.gear', 'transmission.gear']],
      ['transmissionOilTempC', ['can.transmission.oil.temperature', 'transmission.oil.temperature']],
      ['dpfSootLoadPct', ['can.dpf.soot.level', 'dpf.soot.level']],
      ['dpfBackpressureKpa', ['can.dpf.differential.pressure', 'dpf.differential.pressure']],
      ['brakeAirPressure1Kpa', ['can.brake.air.pressure.1', 'brake.air.pressure.1']],
      ['brakeAirPressure2Kpa', ['can.brake.air.pressure.2', 'brake.air.pressure.2']],
      ['totalVehicleWeightKg', ['can.vehicle.weight', 'vehicle.weight']],
      ['hydraulicOilTempC', ['can.hydraulic.oil.temperature', 'hydraulic.oil.temperature']],
      ['hydraulicPressureKpa', ['can.hydraulic.pressure', 'hydraulic.pressure']],
      ['reeferTemp1C', ['refrigerator.temperature.1', 'ble.sensor.temperature.1']],
      ['reeferTemp2C', ['refrigerator.temperature.2', 'ble.sensor.temperature.2']],
      ['reeferSetpointC', ['refrigerator.setpoint.temperature']],
      ['humidityPct', ['sensor.humidity.1', 'ble.sensor.humidity.1']],
    ];
    for (const [targetKey, sourceKeys] of canMappings) {
      for (const srcKey of sourceKeys) {
        const val = this.parseFiniteNumber(msg[srcKey]);
        if (val !== null) {
          extraIot[targetKey] = val;
          break;
        }
      }
    }

    if (msg['can.dpf.regeneration.status'] !== undefined) {
      extraIot.dpfRegenActive = Boolean(msg['can.dpf.regeneration.status']);
    }
    if (msg['obd.mil.status'] !== undefined || msg['can.mil.status'] !== undefined) {
      extraIot.milActive = Boolean(msg['obd.mil.status'] ?? msg['can.mil.status']);
    }
    if (msg['door.open.status'] !== undefined) {
      extraIot.reeferDoorOpen = Boolean(msg['door.open.status']);
    }
    const vinRaw = msg['vehicle.vin'] ?? msg['can.vin'] ?? msg['obd.vin'];
    if (typeof vinRaw === 'string' && vinRaw.trim().length > 0) {
      extraIot.vin = vinRaw.trim();
    }

    const axleWeight = this.parseFiniteNumber(msg['can.axle.weight'] ?? msg['axle.weight']);

    return {
      time: eventTime,
      tenantId,
      vehicleId,
      deviceImei: imei,
      sourceProvider: IngestionSource.FLESPI,
      latitude: this.parseFiniteNumber(msg['position.latitude']) ?? 0,
      longitude: this.parseFiniteNumber(msg['position.longitude']) ?? 0,
      altitudeM: this.parseFiniteNumber(msg['position.altitude']) ?? 0,
      speedKmh: Number(speedKmh.toFixed(2)),
      headingDeg: Math.max(0, Math.min(360, this.parseFiniteNumber(msg['position.direction']) ?? 0)),
      ignitionOn: ignition,
      engineState,
      odometerKm: mileageKm !== null ? Number(mileageKm.toFixed(3)) : null,
      engineHoursSec,
      engineRpm: rpm,
      engineLoadPct: engineLoad !== null ? Math.round(engineLoad) : null,
      coolantTempC: coolantTemp !== null ? Math.round(coolantTemp) : null,
      ambientTempC: ambientTemp !== null ? Math.round(ambientTemp) : null,
      batteryMv,
      fuelLevelPct: fuelLevel !== null ? Number(fuelLevel.toFixed(2)) : null,
      fuelUsedTotalL: fuelConsumed !== null ? Number(fuelConsumed.toFixed(2)) : null,
      defLevelPct: adblueLevel !== null ? Number(adblueLevel.toFixed(2)) : null,
      oilPressureKpa: oilPressure !== null ? Number(oilPressure.toFixed(2)) : null,
      fuelRateLPerHour: fuelRate !== null ? Number(fuelRate.toFixed(2)) : null,
      retarderTorquePct: retarderTorque !== null ? Math.round(retarderTorque) : null,
      axleWeightKg: axleWeight !== null ? Number(axleWeight.toFixed(1)) : null,
      ptoEngaged: Boolean(msg['can.pto.status'] || msg['pto.status']),
      harshEvent,
      dtcCodes,
      extraIotSensors: extraIot,
      needsFlespiFailover: false,
    };
  }

  stripCanFieldsForGpsOnly(event: CanonicalTelemetryEvent): CanonicalTelemetryEvent {
    const gnssOnlyExtra: Record<string, unknown> = {};
    for (const k of ['satellitesCount', 'hdop', 'gsmSignalLevel', 'internalBatteryPct']) {
      if (event.extraIotSensors && event.extraIotSensors[k] !== undefined) {
        gnssOnlyExtra[k] = event.extraIotSensors[k];
      }
    }
    return {
      ...event,
      engineRpm: null,
      engineLoadPct: null,
      coolantTempC: null,
      ambientTempC: null,
      fuelLevelPct: null,
      fuelUsedTotalL: null,
      defLevelPct: null,
      oilPressureKpa: null,
      fuelRateLPerHour: null,
      retarderTorquePct: null,
      axleWeightKg: null,
      dtcCodes: [],
      extraIotSensors: gnssOnlyExtra,
    };
  }

  /**
   * 3. Synthétiseur Cinématique Mode 0 (Sans Boîtier : Ticket Naftal, DVIR Mobile, Mission Valhalla)
   */
  fromMode0VirtualEvent(
    req: Mode0VirtualIngestionDto,
    trustedTenantId?: string,
  ): CanonicalTelemetryEvent {
    const resolvedTenantId = trustedTenantId ?? req.tenantId;
    if (!resolvedTenantId) {
      throw new Error('Contexte tenant manquant pour la synthèse Mode 0.');
    }
    let newOdomKm = req.currentDbOdometerKm;
    let newHours = req.currentDbEngineHours;
    let fuelPct: number | null = null;

    if (req.eventType === Mode0EventType.NAFTAL_FUEL_TICKET && req.naftalLitersFilled) {
      const severityCorr = 2.0 - (req.climateSeverityAlpha ?? 0.75);
      const deltaKm =
        (req.naftalLitersFilled * 100.0) / ((req.refConsumptionL100Km ?? 34.0) * severityCorr);
      const deltaHours = deltaKm / 42.0;
      newOdomKm = req.reportedOdometerKm ?? req.currentDbOdometerKm + deltaKm;
      newHours = req.currentDbEngineHours + deltaHours;
      fuelPct = 100.0;
    } else if (req.eventType === Mode0EventType.VALHALLA_MISSION_COMPLETED) {
      const deltaKm = req.missionDistanceKm ?? 0;
      const deltaHours = req.missionDurationHours ?? deltaKm / 45.0;
      newOdomKm = req.currentDbOdometerKm + deltaKm;
      newHours = req.currentDbEngineHours + deltaHours;
    } else if (req.eventType === Mode0EventType.MOBILE_DVIR_ODOMETER) {
      if (req.reportedOdometerKm) {
        newOdomKm = Math.max(req.currentDbOdometerKm, req.reportedOdometerKm);
      }
      if (req.reportedEngineHours) {
        newHours = Math.max(req.currentDbEngineHours, req.reportedEngineHours);
      }
    }

    return {
      time: req.recordedAt ?? new Date().toISOString(),
      tenantId: resolvedTenantId,
      vehicleId: req.vehicleId,
      deviceImei: `VIRTUAL-MODE0-${req.vehicleId.slice(0, 8)}`,
      sourceProvider: IngestionSource.VIRTUAL_MODE_0,
      latitude: req.latitude ?? 36.7525,
      longitude: req.longitude ?? 3.042,
      altitudeM: 0,
      speedKmh: 0,
      headingDeg: 0,
      ignitionOn: false,
      engineState: EngineStateEnum.OFF,
      odometerKm: Number(newOdomKm.toFixed(2)),
      engineHoursSec: Math.round(newHours * 3600),
      engineRpm: null,
      engineLoadPct: null,
      coolantTempC: null,
      ambientTempC: null,
      batteryMv: null,
      fuelLevelPct: fuelPct,
      fuelUsedTotalL: null,
      defLevelPct: null,
      ptoEngaged: false,
      harshEvent: null,
      dtcCodes: [],
      extraIotSensors: { mode0Trigger: req.eventType },
      needsFlespiFailover: false,
    };
  }
}
