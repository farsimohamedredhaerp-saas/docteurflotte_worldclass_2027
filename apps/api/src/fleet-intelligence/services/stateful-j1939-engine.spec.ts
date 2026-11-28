import { Test, TestingModule } from '@nestjs/testing';
import { StatefulJ1939EngineService } from './stateful-j1939-engine.service';
import { MetricsService } from '../../monitoring/metrics.service';

describe('StatefulJ1939EngineService (Gate G0.6 - Correctif v3.1 T04 Idle Waste)', () => {
  let engine: StatefulJ1939EngineService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [StatefulJ1939EngineService, MetricsService],
    }).compile();

    engine = module.get<StatefulJ1939EngineService>(StatefulJ1939EngineService);
  });

  it('should not fire false positive when transitioning from 10h RUNNING to IDLE', () => {
    const assetId = 'asset-truck-shacman-01';
    let baseTime = new Date('2026-11-21T06:00:00Z').getTime();

    // 1. Le camion roule pendant 10 heures (6h -> 16h)
    for (let hour = 0; hour < 10; hour++) {
      baseTime += 3600 * 1000;
      const state = engine.processIdlePacket({
        assetId,
        deviceTimestampMs: baseTime,
        speedKmh: 75.0,
        engineRpm: 1450,
        ptoEngaged: false,
      });
      expect(state.currentState).toBe('RUNNING');
      expect(state.alert).toBe(false);
    }

    // 2. À 16h00, le camion s'arrête au ralenti (IDLE_CANDIDATE)
    baseTime += 10 * 1000; // +10s
    const candidate = engine.processIdlePacket({
      assetId,
      deviceTimestampMs: baseTime,
      speedKmh: 0.0,
      engineRpm: 600,
      ptoEngaged: false,
    });
    expect(candidate.currentState).toBe('IDLE_CANDIDATE');
    expect(candidate.alert).toBe(false);

    // 3. Paquet suivant (+10s) : Transition vers IDLE_ACCUMULATING
    // Sans le correctif v3.1, la durée calculée aurait été de 10h (36000s) et aurait levé une fausse alerte !
    baseTime += 10 * 1000;
    const accumulating = engine.processIdlePacket({
      assetId,
      deviceTimestampMs: baseTime,
      speedKmh: 0.0,
      engineRpm: 600,
      ptoEngaged: false,
    });
    expect(accumulating.currentState).toBe('IDLE_ACCUMULATING');
    expect(accumulating.alert).toBe(false);
    expect(accumulating.durationSec).toBe(10); // Durée = 10s, pas 36000s !

    // 4. Avancement jusqu'à 19 minutes de ralenti continu (T+19 min)
    baseTime += 19 * 60 * 1000;
    const at19Min = engine.processIdlePacket({
      assetId,
      deviceTimestampMs: baseTime,
      speedKmh: 0.0,
      engineRpm: 600,
      ptoEngaged: false,
    });
    expect(at19Min.currentState).toBe('IDLE_ACCUMULATING');
    expect(at19Min.alert).toBe(false);

    // 5. À T+20 minutes exactement (1200s) : première détection (consecutive_violations = 1)
    baseTime += 60 * 1000;
    const at20MinViolation1 = engine.processIdlePacket({
      assetId,
      deviceTimestampMs: baseTime,
      speedKmh: 0.0,
      engineRpm: 600,
      ptoEngaged: false,
    });
    expect(at20MinViolation1.consecutiveViolations).toBe(1);
    expect(at20MinViolation1.alert).toBe(false); // Double confirmation requise

    // 6. Paquet suivant (+10s) : double confirmation (consecutive_violations = 2) -> ALERTE !
    baseTime += 10 * 1000;
    const at20MinConfirmed = engine.processIdlePacket({
      assetId,
      deviceTimestampMs: baseTime,
      speedKmh: 0.0,
      engineRpm: 600,
      ptoEngaged: false,
    });
    expect(at20MinConfirmed.currentState).toBe('IDLE_CRITICAL_ALERT');
    expect(at20MinConfirmed.alert).toBe(true);
    expect(at20MinConfirmed.durationSec).toBeGreaterThanOrEqual(1200);
  });

  it('should legitimate idle when PTO is engaged (concrete mixer / crane / reefer)', () => {
    const assetId = 'asset-mixer-snvi-02';
    const baseTime = Date.now();

    const state = engine.processIdlePacket({
      assetId,
      deviceTimestampMs: baseTime,
      speedKmh: 0.0,
      engineRpm: 850,
      ptoEngaged: true, // Prise de force active
    });

    expect(state.currentState).toBe('IDLE_LEGITIMATE_PTO');
    expect(state.alert).toBe(false);
  });
});

