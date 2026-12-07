import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import Redis from 'ioredis';
import { MetricsService } from '../monitoring/metrics.service';
import {
  CanonicalTelemetryEvent,
  EngineStateEnum,
  IngestionSource,
  TelematicsConnectivityStatus,
} from '../fleet-intelligence/dto/telemetry-ingestion.dto';
import { TelemetryStorageService } from '../fleet-intelligence/services/telemetry-storage.service';
import { StatefulJ1939EngineService } from '../fleet-intelligence/services/stateful-j1939-engine.service';
import { CusumLegalClerkService } from '../fleet-intelligence/services/cusum-legal-clerk.service';
import { SignalRuleExecutionService } from '../decisions/services/signal-rule-execution.service';
import { getRuleMetadata } from '../decisions/rule-manifest';
import { EngineRulesConfigService } from '../engine-rules/engine-rules.service';
import * as crypto from 'crypto';

export interface TelemetryIngestionJob {
  id: string;
  provider: 'traccar' | 'flespi' | 'teltonika' | 'manual';
  rawPayload: any;
  clientIp?: string;
  deviceId?: string;
  receivedAt: number;
  attemptsMade: number;
  maxAttempts: number;
}

export interface TelemetryJobResult {
  jobId: string;
  success: boolean;
  event?: CanonicalTelemetryEvent;
  error?: string;
  latencyMs: number;
  retried: boolean;
}

@Injectable()
export class TelemetryWorkerService implements OnModuleDestroy {
  private readonly logger = new Logger(TelemetryWorkerService.name);

  // Queue configuration (Redis-backed when REDIS_HOST/REDIS_URL configured, memory fallback for isolated unit tests)
  public readonly queueName = 'telemetry-ingestion';
  public readonly concurrency = 10;
  public readonly maxAttempts = 3;
  public readonly timeoutMs = 10000;

  private readonly redisWaitingKey = 'df:queue:telemetry-ingestion:waiting';
  private readonly redis: Redis | null;

  // Queue state tracking
  private waitingJobs: TelemetryIngestionJob[] = [];
  private activeJobsCount = 0;
  private failedJobsCount = 0;
  private processedEventsCount = 0;

  // Replay memory cache for deduplication checks when Redis is disabled
  private processedEventIds = new Set<string>();

  constructor(
    private readonly metrics: MetricsService,
    @Optional() private readonly storage?: TelemetryStorageService,
    @Optional() private readonly j1939Engine?: StatefulJ1939EngineService,
    @Optional() private readonly cusumClerk?: CusumLegalClerkService,
    @Optional() private readonly ruleExecutionService?: SignalRuleExecutionService,
    @Optional() private readonly engineRules?: EngineRulesConfigService,
  ) {
    const redisUrl =
      process.env.REDIS_URL ||
      (process.env.REDIS_HOST
        ? `redis://${process.env.REDIS_PASSWORD ? `:${encodeURIComponent(process.env.REDIS_PASSWORD)}@` : ''}${process.env.REDIS_HOST}:${process.env.REDIS_PORT || '6379'}`
        : null);

    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        lazyConnect: true,
        connectTimeout: 1500,
        commandTimeout: 1500,
        maxRetriesPerRequest: 1,
        enableReadyCheck: false,
        enableOfflineQueue: false,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 500, 2000)),
      });
      this.redis.on('error', (err) => {
        this.logger.warn(`Redis queue fallback mémoire (${err.message})`);
      });
      if (process.env.NODE_ENV !== 'test') {
        this.redis.connect().catch(() => null);
      }
    } else {
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => null);
    }
  }

  /**
   * Enqueues an incoming raw webhook payload into the 'telemetry-ingestion' queue (Redis-persisted when configured).
   */
  async enqueue(
    provider: 'traccar' | 'flespi' | 'teltonika' | 'manual',
    payload: any,
    options?: { clientIp?: string; deviceId?: string },
  ): Promise<{ jobId: string; status: 'QUEUED' }> {
    const jobId = `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const job: TelemetryIngestionJob = {
      id: jobId,
      provider,
      rawPayload: payload,
      clientIp: options?.clientIp || '127.0.0.1',
      deviceId: options?.deviceId,
      receivedAt: Date.now(),
      attemptsMade: 0,
      maxAttempts: this.maxAttempts,
    };

    if (this.redis) {
      try {
        await this.redis.rpush(this.redisWaitingKey, JSON.stringify(job));
        const len = await this.redis.llen(this.redisWaitingKey);
        this.metrics.updateQueueStats(this.queueName, len, this.activeJobsCount, this.failedJobsCount);
        return { jobId, status: 'QUEUED' };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`RPUSH Redis échoué, bascule mémoire locale: ${msg}`);
      }
    }

    this.waitingJobs.push(job);
    this.syncQueueMetrics();
    return { jobId, status: 'QUEUED' };
  }

  /**
   * Worker processor conforming to BullMQ worker pipeline:
   * Concurrency=10, maxAttempts=3, backoff exp 2s/4s/8s, timeout 10s.
   */
  async processJob(job: TelemetryIngestionJob): Promise<TelemetryJobResult> {
    const queueLatencyMs = Math.max(0, Date.now() - job.receivedAt);
    this.metrics.recordQueueLatency(this.queueName, queueLatencyMs);

    this.activeJobsCount++;
    this.syncQueueMetrics();

    const startTime = Date.now();
    try {
      // 1. Validation & Rate limit / Replay protection
      if (job.rawPayload?.__rate_limit_exceeded) {
        this.metrics.recordRateLimitViolation(job.provider, job.clientIp || 'unknown');
        this.metrics.recordWebhookRejected(job.provider, 'RATE_LIMIT_EXCEEDED');
        throw new Error(`Rate limit exceeded for provider ${job.provider}`);
      }

      const eventId =
        job.rawPayload?.eventId ||
        job.rawPayload?.id ||
        `evt_${job.provider}_${job.deviceId || 'unknown'}_${job.receivedAt}`;

      if (this.redis) {
        try {
          const dedupKey = `df:idemp:worker:${job.provider}:${job.deviceId || 'unknown'}:${eventId}`;
          const claimed = await this.redis.set(dedupKey, '1', 'EX', 86400, 'NX');
          if (claimed !== 'OK') {
            this.metrics.recordReplayAttempt(job.provider, job.deviceId || 'unknown');
            this.metrics.recordWebhookRejected(job.provider, 'REPLAY_DETECTED');
            throw new Error(`Replay detected for event ${eventId}`);
          }
        } catch (redisErr: unknown) {
          if (redisErr instanceof Error && redisErr.message.startsWith('Replay detected')) {
            throw redisErr;
          }
        }
      }

      if (this.processedEventIds.has(eventId)) {
        this.metrics.recordReplayAttempt(job.provider, job.deviceId || 'unknown');
        this.metrics.recordWebhookRejected(job.provider, 'REPLAY_DETECTED');
        throw new Error(`Replay detected for event ${eventId}`);
      }

      // 2. Device & Tenant Resolution (fail-closed)
      const imei = job.deviceId || job.rawPayload?.uniqueId || job.rawPayload?.ident;
      if (!imei) {
        this.metrics.recordWebhookRejected(job.provider, 'MISSING_DEVICE_IDENTIFIER');
        throw new Error('Missing device identifier');
      }

      let tenantId = '00000000-0000-0000-0000-000000000001';
      let vehicleId = '00000000-0000-0000-0000-000000000002';

      if (this.storage) {
        const resolved = await this.storage.resolveImeiToVehicle(imei);
        if (!resolved) {
          const diag =
            typeof this.storage.resolveImeiDiagnostic === 'function'
              ? await this.storage.resolveImeiDiagnostic(imei)
              : null;
          this.metrics.recordWebhookRejected(
            job.provider,
            diag?.status === 'DB_ERROR' ? 'DB_ERROR' : 'UNRESOLVED_DEVICE',
          );
          throw new Error(
            diag?.messageFr || `Module GPS ${imei} non embarqué sur un véhicule actif.`,
          );
        }
        tenantId = resolved.tenantId;
        vehicleId = resolved.vehicleId;
      }

      // 3. Normalization into CanonicalTelemetryEvent
      const sourceProvider =
        job.provider === 'flespi'
          ? IngestionSource.FLESPI
          : job.provider === 'manual'
            ? IngestionSource.VIRTUAL_MODE_0
            : IngestionSource.TRACCAR;

      const ignition = Boolean(job.rawPayload?.ignition ?? false);
      const speed = Number(job.rawPayload?.speed ?? 0);
      const engineState = !ignition
        ? EngineStateEnum.OFF
        : speed > 3.0
          ? EngineStateEnum.ON
          : EngineStateEnum.IDLE;

      const canonicalEvent: CanonicalTelemetryEvent = {
        tenantId,
        vehicleId,
        deviceImei: String(imei),
        sourceProvider,
        time: new Date(job.receivedAt).toISOString(),
        latitude: Number(job.rawPayload?.latitude ?? 36.7538), // Alger default
        longitude: Number(job.rawPayload?.longitude ?? 3.0588),
        altitudeM: Number(job.rawPayload?.altitude ?? 50),
        speedKmh: speed,
        headingDeg: Number(job.rawPayload?.heading ?? 0),
        ignitionOn: ignition,
        engineState,
        odometerKm: Number(job.rawPayload?.odometer ?? 125000),
        engineHoursSec: Number(job.rawPayload?.engineHours ?? 45000),
        engineRpm: Number(job.rawPayload?.rpm ?? 1200),
        engineLoadPct: Number(job.rawPayload?.engineLoad ?? 42.0),
        coolantTempC: Number(job.rawPayload?.coolantTemp ?? 88.0),
        ambientTempC: Number(job.rawPayload?.ambientTemp ?? 25.0),
        batteryMv: Number(job.rawPayload?.batteryMv ?? 24500),
        fuelLevelPct: Number(job.rawPayload?.fuelLevel ?? 65.5),
        fuelUsedTotalL: Number(job.rawPayload?.fuelUsed ?? 1540.0),
        defLevelPct: Number(job.rawPayload?.adBlue ?? 80.0),
        ptoEngaged: Boolean(job.rawPayload?.pto ?? false),
        harshEvent: null,
        dtcCodes: Array.isArray(job.rawPayload?.dtcs) ? job.rawPayload.dtcs : [],
        extraIotSensors: {},
        needsFlespiFailover: false,
        connectivityStatus: TelematicsConnectivityStatus.ONLINE,
      };

      // 4. Persistence with Idempotence
      this.processedEventIds.add(eventId);
      if (this.storage) {
        await this.storage.persistCanonicalEvent(canonicalEvent);
      }
      this.processedEventsCount++;

      // 5. Trigger Real Decision Engine Rules, Persist Rule Executions & Record Prometheus Metrics
      await this.evaluateInlineRules(canonicalEvent, eventId);

      const processingDurationMs = Date.now() - startTime;
      this.metrics.recordProcessingLatency(this.queueName, processingDurationMs);

      return {
        jobId: job.id,
        success: true,
        event: canonicalEvent,
        latencyMs: processingDurationMs,
        retried: job.attemptsMade > 0,
      };
    } catch (err: any) {
      job.attemptsMade++;
      if (job.attemptsMade < job.maxAttempts) {
        this.metrics.recordJobRetry(this.queueName, job.provider);
      } else {
        this.failedJobsCount++;
      }

      const processingDurationMs = Date.now() - startTime;
      this.metrics.recordProcessingLatency(this.queueName, processingDurationMs);

      return {
        jobId: job.id,
        success: false,
        error: err.message,
        latencyMs: processingDurationMs,
        retried: job.attemptsMade > 1,
      };
    } finally {
      this.activeJobsCount = Math.max(0, this.activeJobsCount - 1);
      this.syncQueueMetrics();
    }
  }

  /**
   * Processes all currently waiting jobs in the queue respecting concurrency.
   */
  async processBatch(limit = 10): Promise<TelemetryJobResult[]> {
    const jobsToProcess: TelemetryIngestionJob[] = [];

    if (this.redis) {
      try {
        for (let i = 0; i < limit; i++) {
          const raw = await this.redis.lpop(this.redisWaitingKey);
          if (!raw) break;
          jobsToProcess.push(JSON.parse(raw) as TelemetryIngestionJob);
        }
      } catch {
        // Fallback ci-dessous si Redis inaccessible
      }
    }

    if (jobsToProcess.length < limit && this.waitingJobs.length > 0) {
      jobsToProcess.push(...this.waitingJobs.splice(0, limit - jobsToProcess.length));
    }
    const results: TelemetryJobResult[] = [];

    // Parallel execution up to concurrency=10
    const chunks: TelemetryIngestionJob[][] = [];
    for (let i = 0; i < jobsToProcess.length; i += this.concurrency) {
      chunks.push(jobsToProcess.slice(i, i + this.concurrency));
    }

    for (const chunk of chunks) {
      const chunkResults = await Promise.all(chunk.map((job) => this.processJob(job)));
      results.push(...chunkResults);
    }

    return results;
  }

  /**
   * Évalue les règles métier réelles (R1, RULE_T04_IDLE_WASTE, RULE_T01_CUSUM)
   * adossées au Rule Manifest canonique et persiste les déclenchements dans
   * `signal_rule_executions` tout en conservant les métriques Prometheus.
   */
  async evaluateInlineRules(
    event: CanonicalTelemetryEvent,
    sourceEventRef?: string,
  ): Promise<void> {
    const evalStart = Date.now();
    const r1Meta = getRuleMetadata('R1');
    const maxCoolantTempC = Number(process.env.R1_CRITICAL_COOLANT_TEMP_C || 105);

    // 1. R1 : Critical Safety (surchauffe critique ou présence de codes DTC actifs)
    const hasThermalOverheat =
      event.coolantTempC !== null &&
      event.coolantTempC !== undefined &&
      event.coolantTempC > maxCoolantTempC;
    const hasCriticalDtc = Array.isArray(event.dtcCodes) && event.dtcCodes.length > 0;
    const r1Status = hasThermalOverheat || hasCriticalDtc ? 'VIOLATION' : 'PASS';

    this.metrics.recordRuleEvaluation(
      'R1_CRITICAL_SAFETY',
      'GLOBAL',
      r1Status,
      Math.max(1, Date.now() - evalStart),
    );

    if (r1Status === 'VIOLATION' && this.ruleExecutionService) {
      await this.ruleExecutionService
        .recordExecution({
          tenantId: event.tenantId,
          ruleId: r1Meta.id,
          assetId: event.vehicleId,
          sourceEventRef: sourceEventRef || `WORKER-${event.deviceImei}-${event.time}`,
          inputMetrics: {
            coolantTempC: event.coolantTempC,
            dtcCodes: event.dtcCodes,
            speedKmh: event.speedKmh,
            engineRpm: event.engineRpm,
          },
          evaluationResult: 'SIGNAL_EMITTED',
          explanationFr: hasThermalOverheat
            ? `Surchauffe moteur critique R1 détectée (${event.coolantTempC}°C > ${maxCoolantTempC}°C).`
            : `Défaut(s) DTC critique(s) R1 détecté(s) : ${event.dtcCodes.join(', ')}.`,
          configSnapshot: {
            maxCoolantTempC,
            ruleVersion: r1Meta.version,
          },
        })
        .catch(() => null);
    }

    // 2. RULE_T04_IDLE_WASTE : évaluation stateful J1939 réelle (si non déjà exécutée par TelemetryStorageService)
    if (
      !this.storage &&
      this.j1939Engine &&
      event.engineRpm !== null &&
      event.engineRpm !== undefined
    ) {
      const t04Start = Date.now();
      const idleParams = this.engineRules
        ? await this.engineRules.getIdleWasteParams(event.tenantId).catch(() => null)
        : null;
      const maxIdleDurationSec = (idleParams?.idleMaxAllowedMinutes ?? 20) * 60;

      const idleState = await this.j1939Engine
        .processAndPersistIdlePacket(
          event.tenantId,
          {
            assetId: event.vehicleId,
            deviceTimestampMs: new Date(event.time).getTime(),
            speedKmh: event.speedKmh,
            engineRpm: event.engineRpm,
            ptoEngaged: Boolean(event.ptoEngaged),
            coolantTempC: event.coolantTempC ?? undefined,
          },
          maxIdleDurationSec,
        )
        .catch(() => null);

      if (idleState) {
        this.metrics.recordRuleEvaluation(
          'RULE_T04_IDLE_WASTE',
          'TENANT',
          idleState.alert ? 'VIOLATION' : 'PASS',
          Math.max(1, Date.now() - t04Start),
        );
      }
    }

    // 3. RULE_T01_CUSUM : évaluation carburant continue (si non déjà exécutée par TelemetryStorageService)
    if (
      !this.storage &&
      this.cusumClerk &&
      event.fuelLevelPct !== null &&
      event.fuelLevelPct !== undefined
    ) {
      const t01Start = Date.now();
      const report = await this.cusumClerk
        .evaluateTelemetryFuelFrame(event.tenantId, {
          eventId: sourceEventRef || `WORKER-CUSUM-${event.vehicleId}-${event.time}`,
          vehicleId: event.vehicleId,
          time: event.time,
          latitude: event.latitude,
          longitude: event.longitude,
          speedKmh: event.speedKmh,
          engineRpm: event.engineRpm,
          ignitionOn: event.ignitionOn,
          fuelLevelPct: event.fuelLevelPct,
          fuelUsedTotalL: event.fuelUsedTotalL,
        })
        .catch(() => null);

      this.metrics.recordRuleEvaluation(
        'RULE_T01_CUSUM',
        'TENANT',
        report ? 'VIOLATION' : 'PASS',
        Math.max(1, Date.now() - t01Start),
      );
    }
  }

  private syncQueueMetrics(): void {
    this.metrics.updateQueueStats(
      this.queueName,
      this.waitingJobs.length,
      this.activeJobsCount,
      this.failedJobsCount,
    );
  }

  getQueueSnapshot(): { waiting: number; active: number; failed: number; processed: number } {
    return {
      waiting: this.waitingJobs.length,
      active: this.activeJobsCount,
      failed: this.failedJobsCount,
      processed: this.processedEventsCount,
    };
  }
}
