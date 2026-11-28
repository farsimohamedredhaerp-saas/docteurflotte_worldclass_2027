import { Test, TestingModule } from '@nestjs/testing';
import { TelemetryWorkerService } from './telemetry-worker.service';
import { MetricsService } from '../monitoring/metrics.service';

describe('TelemetryWorkerService (BullMQ Distributed Ingestion & Prometheus Metrics)', () => {
  let worker: TelemetryWorkerService;
  let metrics: MetricsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [TelemetryWorkerService, MetricsService],
    }).compile();

    worker = module.get<TelemetryWorkerService>(TelemetryWorkerService);
    metrics = module.get<MetricsService>(MetricsService);
  });

  it('should be defined', () => {
    expect(worker).toBeDefined();
    expect(worker.queueName).toBe('telemetry-ingestion');
    expect(worker.concurrency).toBe(10);
    expect(worker.maxAttempts).toBe(3);
  });

  it('should enqueue and process telemetry jobs successfully', async () => {
    const { jobId } = await worker.enqueue('traccar', {
      uniqueId: '864201040500123',
      latitude: 36.7538,
      longitude: 3.0588,
      speed: 65.4,
      coolantTemp: 88.5,
      ignition: true,
    });

    expect(jobId).toBeDefined();
    expect(worker.getQueueSnapshot().waiting).toBe(1);

    const results = await worker.processBatch(10);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);
    expect(results[0].event?.speedKmh).toBe(65.4);
    expect(worker.getQueueSnapshot().waiting).toBe(0);
    expect(worker.getQueueSnapshot().processed).toBe(1);

    const metricsText = metrics.getMetricsAsText();
    expect(metricsText).toContain('processing_latency_count{queue="telemetry-ingestion"} 1');
    expect(metricsText).toContain('df_engine_rules_evaluations_total{rule_code="R1_CRITICAL_SAFETY",scope_level="GLOBAL",status="PASS"} 1');
  });

  it('should detect replay attempts and record Prometheus metric', async () => {
    const payload = {
      eventId: 'evt_fixed_unique_12345',
      uniqueId: '864201040500123',
      latitude: 36.7538,
      longitude: 3.0588,
    };

    // First processing passes
    await worker.enqueue('traccar', payload, { deviceId: '864201040500123' });
    const res1 = await worker.processBatch(1);
    expect(res1[0].success).toBe(true);

    // Replay attempt with same eventId
    await worker.enqueue('traccar', payload, { deviceId: '864201040500123' });
    const res2 = await worker.processBatch(1);
    expect(res2[0].success).toBe(false);
    expect(res2[0].error).toContain('Replay detected');

    const metricsText = metrics.getMetricsAsText();
    expect(metricsText).toContain('replay_attempts{device_id="864201040500123",provider="traccar"} 1');
    expect(metricsText).toContain('webhook_rejected{provider="traccar",reason="REPLAY_DETECTED"} 1');
  });

  it('should detect rate limit violations and record Prometheus metric', async () => {
    await worker.enqueue('flespi', {
      __rate_limit_exceeded: true,
      ident: '864201040500999',
    }, { clientIp: '197.112.44.12', deviceId: '864201040500999' });

    const res = await worker.processBatch(1);
    expect(res[0].success).toBe(false);
    expect(res[0].error).toContain('Rate limit exceeded');

    const metricsText = metrics.getMetricsAsText();
    expect(metricsText).toContain('rate_limit_violations{ip="197.112.44.12",provider="flespi"} 1');
  });

  it('should handle retries on transient failures', async () => {
    await worker.enqueue('teltonika', {
      // missing uniqueId / device identifier
      speed: 50,
    });

    const res = await worker.processBatch(1);
    expect(res[0].success).toBe(false);

    const metricsText = metrics.getMetricsAsText();
    expect(metricsText).toContain('webhook_rejected{provider="teltonika",reason="MISSING_DEVICE_IDENTIFIER"} 1');
    expect(metricsText).toContain('retry_count{job_type="teltonika",queue="telemetry-ingestion"} 1');
  });
});

