import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as crypto from 'crypto';
import Redis from 'ioredis';

/**
 * Cache Redis (TTL 24h par défaut) pour les calculs de routes & profils Valhalla.
 * Dégradation gracieuse vers cache mémoire borné si Redis est absent (tests unitaires / dev léger).
 */
@Injectable()
export class RouteCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(RouteCacheService.name);
  private redis: Redis | null = null;
  private readonly memoryFallback = new Map<string, { value: string; expiresAt: number }>();
  private readonly maxMemoryEntries = 500;
  private readonly ttlSeconds: number;

  constructor() {
    const rawTtl = Number(process.env.VALHALLA_CACHE_TTL_SECONDS || 86400);
    this.ttlSeconds = Number.isFinite(rawTtl) && rawTtl > 0 ? Math.floor(rawTtl) : 86400;

    const redisUrl =
      process.env.REDIS_URL ||
      (process.env.REDIS_HOST
        ? `redis://${process.env.REDIS_PASSWORD ? `:${encodeURIComponent(process.env.REDIS_PASSWORD)}@` : ''}${process.env.REDIS_HOST}:${process.env.REDIS_PORT || '6379'}`
        : null);

    if (redisUrl && process.env.NODE_ENV !== 'test') {
      try {
        this.redis = new Redis(redisUrl, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
        });
        this.redis.on('error', (err) => {
          this.logger.warn(`Redis indisponible pour RouteCache, bascule mémoire: ${err.message}`);
          this.redis = null;
        });
      } catch {
        this.redis = null;
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => null);
      this.redis = null;
    }
  }

  buildKey(namespace: string, payload: unknown): string {
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
    return `df:valhalla:${namespace}:${hash}`;
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.redis) {
      try {
        const raw = await this.redis.get(key);
        if (raw) {
          return JSON.parse(raw) as T;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Lecture RouteCache Redis échouée: ${msg}`);
      }
    }

    const mem = this.memoryFallback.get(key);
    if (!mem) return null;
    if (Date.now() > mem.expiresAt) {
      this.memoryFallback.delete(key);
      return null;
    }
    return JSON.parse(mem.value) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds = this.ttlSeconds): Promise<void> {
    const serialized = JSON.stringify(value);

    if (this.redis) {
      try {
        await this.redis.setex(key, ttlSeconds, serialized);
        return;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Écriture RouteCache Redis échouée: ${msg}`);
      }
    }

    if (this.memoryFallback.size >= this.maxMemoryEntries) {
      const oldestKey = this.memoryFallback.keys().next().value;
      if (oldestKey) this.memoryFallback.delete(oldestKey);
    }
    this.memoryFallback.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }
}

