import { Test, TestingModule } from '@nestjs/testing';
import { MetricsService } from './metrics.service';

describe('MetricsService (Phase 2F Prometheus Metrics)', () => {
  let service: MetricsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MetricsService],
    }).compile();

    service = module.get<MetricsService>(MetricsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should record decision engine rule evaluation metrics', () => {
    service.recordRuleEvaluation('R1_CRITICAL_SAFETY', 'GLOBAL', 'PASS', 4.5);
    service.recordRuleEvaluation('RULE_09_RAS', 'TENANT', 'VIOLATION', 12.0);

    const metricsText = service.getMetricsAsText();
    expect(metricsText).toContain('df_engine_rules_evaluations_total{rule_code="R1_CRITICAL_SAFETY",scope_level="GLOBAL",status="PASS"} 1');
    expect(metricsText).toContain('df_engine_rules_evaluations_total{rule_code="RULE_09_RAS",scope_level="TENANT",status="VIOLATION"} 1');
    expect(metricsText).toContain('df_engine_rules_evaluation_duration_seconds_count');
    expect(metricsText).toContain('df_engine_rules_evaluation_duration_seconds_bucket');
  });

  it('should record cache hits and misses', () => {
    service.recordCacheHit('L1_MEM');
    service.recordCacheHit('L2_REDIS');
    service.recordCacheMiss('RULE_11_STAMP_DUTY');

    const metricsText = service.getMetricsAsText();
    expect(metricsText).toContain('df_engine_rules_cache_hits_total{cache_tier="L1_MEM"} 1');
    expect(metricsText).toContain('df_engine_rules_cache_hits_total{cache_tier="L2_REDIS"} 1');
    expect(metricsText).toContain('df_engine_rules_cache_misses_total{rule_code="RULE_11_STAMP_DUTY"} 1');
  });

  it('should record locked parameter violations and audit chain breaks', () => {
    service.recordLockedViolation('tenant-123', 'RULE_09_RAS');
    service.recordAuditChainBreak();
    service.recordStatefulGlitch('RULE_T03_CYLINDER_HEAD', 'SPN_UNAVAILABLE');
    service.recordShadowDivergence('tenant-123', 'RULE_09_RAS');

    const metricsText = service.getMetricsAsText();
    expect(metricsText).toContain('df_engine_rules_locked_violations_total{rule_code="RULE_09_RAS",tenant_id="tenant-123"} 1');
    expect(metricsText).toContain('df_engine_rules_audit_chain_breaks_total 1');
    expect(metricsText).toContain('df_engine_rules_stateful_glitches_total{flag_type="SPN_UNAVAILABLE",rule_code="RULE_T03_CYLINDER_HEAD"} 1');
    expect(metricsText).toContain('df_engine_rules_shadow_divergences_total{rule_code="RULE_09_RAS",tenant_id="tenant-123"} 1');
  });

  it('should record BullMQ queue and worker metrics', () => {
    service.updateQueueStats('telemetry-ingestion', 5, 2, 0);
    service.recordWebhookRejected('traccar', 'INVALID_SIGNATURE');
    service.recordRateLimitViolation('flespi', '192.168.1.100');
    service.recordReplayAttempt('teltonika', '864201040500123');
    service.recordQueueLatency('telemetry-ingestion', 45);
    service.recordProcessingLatency('telemetry-ingestion', 12);
    service.recordJobRetry('telemetry-ingestion', 'traccar');
    service.setRedisStatus(true);

    const metricsText = service.getMetricsAsText();
    expect(metricsText).toContain('queue_waiting{queue="telemetry-ingestion"} 5');
    expect(metricsText).toContain('queue_active{queue="telemetry-ingestion"} 2');
    expect(metricsText).toContain('queue_failed{queue="telemetry-ingestion"} 0');
    expect(metricsText).toContain('webhook_rejected{provider="traccar",reason="INVALID_SIGNATURE"} 1');
    expect(metricsText).toContain('rate_limit_violations{ip="192.168.1.100",provider="flespi"} 1');
    expect(metricsText).toContain('replay_attempts{device_id="864201040500123",provider="teltonika"} 1');
    expect(metricsText).toContain('redis_status 1');
    expect(metricsText).toContain('queue_latency_count{queue="telemetry-ingestion"} 1');
    expect(metricsText).toContain('processing_latency_count{queue="telemetry-ingestion"} 1');
    expect(metricsText).toContain('retry_count{job_type="traccar",queue="telemetry-ingestion"} 1');
  });
});

