import { CanJ1939DecoderService } from './can-j1939-decoder.service';

describe('CanJ1939DecoderService — Multi-Protocole Agnostique de Marque', () => {
  const decoder = new CanJ1939DecoderService();

  it('normalise les attributs universels Traccar (Ruptela / Queclink / Concox / OsmAnd) sans dépendre de Teltonika', () => {
    const res = decoder.enrichFromUniversalAttributes({
      rpm: 2150,
      coolantTemp: 89,
      fuelLevel: 64.5,
      odometer: 185400000,
      dtcs: 'P0087,P0133',
    });

    expect(res.metrics.engineRpm).toBe(2150);
    expect(res.metrics.coolantTempC).toBe(89);
    expect(res.metrics.fuelLevelPct).toBe(64.5);
    expect(res.metrics.odometerMeters).toBe(185400000);
    expect(res.dtcs).toEqual(['P0087', 'P0133']);
    expect(res.detectedProtocols).toContain('UNIVERSAL_TELEMATICS');
  });

  it('normalise les clés canoniques flespi (can.* et obd.*) indépendamment du fabricant', () => {
    const res = decoder.enrichFromUniversalAttributes({
      'can.engine.rpm': 1420,
      'can.engine.coolant.temperature': 91,
      'obd.fuel.level': 52,
      'obd.mil.status': true,
    });

    expect(res.metrics.engineRpm).toBe(1420);
    expect(res.metrics.coolantTempC).toBe(91);
    expect(res.metrics.obdFuelLevelPct).toBe(52);
    expect(res.metrics.milActive).toBe(1);
    expect(res.detectedProtocols).toEqual(expect.arrayContaining(['FLESPI_CAN', 'OBD2_CAN']));
  });

  it('décode les trames OBD-II ISO 15765-4 Mode 01 (RPM, Temp Eau, Carburant, Batterie)', () => {
    const rpmRes = decoder.decodeRawObd2Frame('04 41 0C 1A F8');
    expect(rpmRes.mode).toBe('MODE_01_LIVE');
    expect(rpmRes.pidHex).toBe('0x0C');
    expect(rpmRes.metrics.obdEngineRpm).toBe(1726);

    const tempRes = decoder.decodeRawObd2Frame('03 41 05 82');
    expect(tempRes.metrics.obdCoolantTempC).toBe(90);

    const battRes = decoder.decodeRawObd2Frame('04 41 42 36 B0');
    expect(battRes.metrics.batteryV).toBe(14);
  });

  it('décode les trames OBD-II Mode 03 (0x43) en codes défaut standards P/C/B/U', () => {
    const dtcRes = decoder.decodeRawObd2Frame('43 00 87 01 33 C1 23');
    expect(dtcRes.mode).toBe('MODE_03_DTC');
    expect(dtcRes.dtcs).toEqual(['P0087', 'P0133', 'U0123']);
  });
});
