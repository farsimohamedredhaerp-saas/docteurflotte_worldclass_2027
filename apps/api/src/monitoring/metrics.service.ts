import { Injectable, Logger } from '@nestjs/common';

export type MetricLabels = Record<string, string | number | boolean | undefined>;

interface CounterMetric {
  name: string;
  help: string;
  values: Map<string, { value: number; labels: MetricLabels }>;
}

interface GaugeMetric {
  name: string;
  help: string;
  values: Map<string, { value: number; labels: MetricLabels }>;
}

interface HistogramMetric {
  name: string;
  help: string;
  buckets: number[];
  values: Map<string, { sum: number; count: number; bucketCounts: number[]; labels: MetricLabels }>;
}

@Injectable()
export class MetricsService {
  private readonly logger = new Logger(MetricsService.name);

  private counters = new Map<string, CounterMetric>();
  private gauges = new Map<string, GaugeMetric>();
  private histograms = new Map<string, HistogramMetric>();

  constructor() {
    this.registerPhase2FMetrics();
  }

  private registerPhase2FMetrics(): void {
    // Phase 2F Decision Engine Metrics
    this.registerCounter(
      'df_engine_rules_evaluations_total',
      'Total number of decision engine rule evaluations',
    );
    this.registerHistogram(
      'df_engine_rules_evaluation_duration_seconds',
      'Duration of decision engine rule evaluations in seconds',
      [0.001, 0.005, 0.01, 0.025, 0.05, 0.1], // 1ms, 5ms, 10ms, 25ms, 50ms, 100ms
    );
    this.registerCounter(
      'df_engine_rules_cache_hits_total',
      'Total number of cache hits in decision engine resolver',
    );
    this.registerCounter(
      'df_engine_rules_cache_misses_total',
      'Total number of cache misses in decision engine resolver',
    );
    this.registerCounter(
      'df_engine_rules_locked_violations_total',
      'Total attempts to override law-locked parameters (is_locked_by_law)',
    );
    this.registerCounter(
      'df_engine_rules_audit_chain_breaks_total',
      'Total sequence or hash breaks detected in engine rules audit ledger',
    );
    this.registerCounter(
      'df_engine_rules_stateful_glitches_total',
      'Total J1939 sensor glitches or transient anomalies suppressed before alerting',
    );
    this.registerCounter(
      'df_engine_rules_shadow_divergences_total',
      'Total post-hoc shadowing divergences detected on law-locked parameters',
    );

    // Phase 2F Telemetry & BullMQ Queue Metrics
    this.registerGauge('redis_status', 'Operational health status of Redis distributed cache (1=UP, 0=DOWN)');
    this.registerGauge('queue_waiting', 'Number of jobs currently waiting in BullMQ queue');
    this.registerGauge('queue_active', 'Number of jobs currently actively processing in BullMQ worker');
    this.registerGauge('queue_failed', 'Number of failed jobs in BullMQ dead-letter queue (DLQ)');
    this.registerCounter('webhook_rejected', 'Total number of telemetry webhooks rejected at gateway');
    this.registerCounter('rate_limit_violations', 'Total number of rate limit exceedances on telemetry ingestion');
    this.registerCounter('replay_attempts', 'Total number of detected telemetry replay attempts');
    this.registerHistogram('queue_latency', 'Time spent waiting in queue before processing in seconds', [
      0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0,
    ]);
    this.registerHistogram('processing_latency', 'Processing duration in telemetry worker in seconds', [
      0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0,
    ]);
    this.registerCounter('retry_count', 'Total job execution retries in BullMQ worker');

    // TDOE North Star Metric (Taux de Décisions Opposables Exécutées sans Faute Opérationnelle)
    this.registerGauge('df_tdoe_score_ratio', 'Current ratio of executed unassailable decisions without operational fault [0-1]');
    this.registerCounter('df_tdoe_decisions_emitted_total', 'Total number of decision recommendations emitted by decision engine');
    this.registerCounter('df_tdoe_decisions_actioned_total', 'Total number of decision recommendations actioned by fleet managers');
    this.registerCounter('df_tdoe_operational_faults_total', 'Total number of operational faults or refuted false decisions');

    // Default Redis status to healthy (1)
    this.setGauge('redis_status', 1);
  }

  // --- Registration helpers ---
  registerCounter(name: string, help: string): void {
    if (!this.counters.has(name)) {
      this.counters.set(name, { name, help, values: new Map() });
    }
  }

  registerGauge(name: string, help: string): void {
    if (!this.gauges.has(name)) {
      this.gauges.set(name, { name, help, values: new Map() });
    }
  }

  registerHistogram(name: string, help: string, buckets: number[]): void {
    if (!this.histograms.has(name)) {
      this.histograms.set(name, {
        name,
        help,
        buckets: [...buckets].sort((a, b) => a - b),
        values: new Map(),
      });
    }
  }

  // --- Operations ---
  incrementCounter(name: string, labels: MetricLabels = {}, amount = 1): void {
    const counter = this.counters.get(name);
    if (!counter) {
      this.registerCounter(name, name);
      return this.incrementCounter(name, labels, amount);
    }
    const key = this.serializeLabels(labels);
    const current = counter.values.get(key) || { value: 0, labels };
    current.value += amount;
    counter.values.set(key, current);
  }

  setGauge(name: string, value: number, labels: MetricLabels = {}): void {
    const gauge = this.gauges.get(name);
    if (!gauge) {
      this.registerGauge(name, name);
      return this.setGauge(name, value, labels);
    }
    const key = this.serializeLabels(labels);
    gauge.values.set(key, { value, labels });
  }

  observeHistogram(name: string, value: number, labels: MetricLabels = {}): void {
    const hist = this.histograms.get(name);
    if (!hist) {
      this.registerHistogram(name, name, [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0]);
      return this.observeHistogram(name, value, labels);
    }
    const key = this.serializeLabels(labels);
    let entry = hist.values.get(key);
    if (!entry) {
      entry = {
        sum: 0,
        count: 0,
        bucketCounts: new Array(hist.buckets.length).fill(0),
        labels,
      };
      hist.values.set(key, entry);
    }

    entry.sum += value;
    entry.count += 1;
    for (let i = 0; i < hist.buckets.length; i++) {
      if (value <= hist.buckets[i]) {
        entry.bucketCounts[i] += 1;
      }
    }
  }

  // Convenience methods matching Phase 2F contracts
  recordRuleEvaluation(
    ruleCode: string,
    scopeLevel: 'GLOBAL' | 'WILAYA' | 'TENANT' | 'VEHICLE',
    status: 'PASS' | 'VIOLATION' | 'OVERRIDDEN' | 'ERROR',
    durationMs: number,
  ): void {
    this.incrementCounter('df_engine_rules_evaluations_total', {
      rule_code: ruleCode,
      scope_level: scopeLevel,
      status,
    });
    this.observeHistogram(
      'df_engine_rules_evaluation_duration_seconds',
      durationMs / 1000.0,
      { rule_code: ruleCode, scope_level: scopeLevel },
    );
  }

  recordCacheHit(cacheTier: 'L1_MEM' | 'L2_REDIS'): void {
    this.incrementCounter('df_engine_rules_cache_hits_total', { cache_tier: cacheTier });
  }

  recordCacheMiss(ruleCode: string): void {
    this.incrementCounter('df_engine_rules_cache_misses_total', { rule_code: ruleCode });
  }

  recordLockedViolation(tenantId: string, ruleCode: string): void {
    this.incrementCounter('df_engine_rules_locked_violations_total', {
      tenant_id: tenantId,
      rule_code: ruleCode,
    });
  }

  recordAuditChainBreak(): void {
    this.incrementCounter('df_engine_rules_audit_chain_breaks_total', {});
  }

  recordStatefulGlitch(ruleCode: string, flagType: string): void {
    this.incrementCounter('df_engine_rules_stateful_glitches_total', {
      rule_code: ruleCode,
      flag_type: flagType,
    });
  }

  recordShadowDivergence(tenantId: string, ruleCode: string): void {
    this.incrementCounter('df_engine_rules_shadow_divergences_total', {
      tenant_id: tenantId,
      rule_code: ruleCode,
    });
  }

  // Queue & Ingestion helpers
  updateQueueStats(queue: string, waiting: number, active: number, failed: number): void {
    this.setGauge('queue_waiting', waiting, { queue });
    this.setGauge('queue_active', active, { queue });
    this.setGauge('queue_failed', failed, { queue });
  }

  recordWebhookRejected(provider: string, reason: string): void {
    this.incrementCounter('webhook_rejected', { provider, reason });
  }

  recordRateLimitViolation(provider: string, ip: string): void {
    this.incrementCounter('rate_limit_violations', { provider, ip });
  }

  recordReplayAttempt(provider: string, deviceId: string): void {
    this.incrementCounter('replay_attempts', { provider, device_id: deviceId });
  }

  recordQueueLatency(queue: string, latencyMs: number): void {
    this.observeHistogram('queue_latency', latencyMs / 1000.0, { queue });
  }

  recordProcessingLatency(queue: string, durationMs: number): void {
    this.observeHistogram('processing_latency', durationMs / 1000.0, { queue });
  }

  recordJobRetry(queue: string, jobType: string): void {
    this.incrementCounter('retry_count', { queue, job_type: jobType });
  }

  setRedisStatus(isUp: boolean): void {
    this.setGauge('redis_status', isUp ? 1 : 0);
  }

  // --- Prometheus Text Exposition Output ---
  getMetricsAsText(): string {
    const lines: string[] = [];

    // Gauges
    for (const [name, gauge] of this.gauges.entries()) {
      lines.push(`# HELP ${name} ${gauge.help}`);
      lines.push(`# TYPE ${name} gauge`);
      if (gauge.values.size === 0) {
        lines.push(`${name} 0`);
      } else {
        for (const { value, labels } of gauge.values.values()) {
          const serialized = this.formatLabels(labels);
          lines.push(`${name}${serialized} ${value}`);
        }
      }
    }

    // Counters
    for (const [name, counter] of this.counters.entries()) {
      lines.push(`# HELP ${name} ${counter.help}`);
      lines.push(`# TYPE ${name} counter`);
      if (counter.values.size === 0) {
        lines.push(`${name} 0`);
      } else {
        for (const { value, labels } of counter.values.values()) {
          const serialized = this.formatLabels(labels);
          lines.push(`${name}${serialized} ${value}`);
        }
      }
    }

    // Histograms
    for (const [name, hist] of this.histograms.entries()) {
      lines.push(`# HELP ${name} ${hist.help}`);
      lines.push(`# TYPE ${name} histogram`);
      for (const entry of hist.values.values()) {
        const baseLabels = entry.labels;
        for (let i = 0; i < hist.buckets.length; i++) {
          const bVal = hist.buckets[i];
          const bLabels = { ...baseLabels, le: bVal.toString() };
          lines.push(`${name}_bucket${this.formatLabels(bLabels)} ${entry.bucketCounts[i]}`);
        }
        lines.push(`${name}_bucket${this.formatLabels({ ...baseLabels, le: '+Inf' })} ${entry.count}`);
        lines.push(`${name}_sum${this.formatLabels(baseLabels)} ${entry.sum.toFixed(6)}`);
        lines.push(`${name}_count${this.formatLabels(baseLabels)} ${entry.count}`);
      }
    }

    return lines.join('\n') + '\n';
  }

  private serializeLabels(labels: MetricLabels): string {
    return Object.keys(labels)
      .sort()
      .map((k) => `${k}=${String(labels[k])}`)
      .join(',');
  }

  private formatLabels(labels: MetricLabels): string {
    const keys = Object.keys(labels).filter((k) => labels[k] !== undefined && labels[k] !== '');
    if (keys.length === 0) return '';
    const formatted = keys
      .sort()
      .map((k) => `${k}="${String(labels[k]).replace(/"/g, '\\"')}"`)
      .join(',');
    return `{${formatted}}`;
  }
}

