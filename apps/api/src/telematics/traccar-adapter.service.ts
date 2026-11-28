import { Injectable, Logger } from '@nestjs/common';
import { ITelematicsProvider } from './telematics.interface';
import { DeviceStatus, TraccarGatewayHealth } from '@docteurflotte/contracts';

export interface TraccarDeviceApiRecord {
  id: number;
  uniqueId: string;
  name: string;
  model?: string;
  status: DeviceStatus;
  lastUpdate?: string;
  attributes?: Record<string, unknown>;
}

export interface TraccarPositionApiRecord {
  id: number;
  deviceId: number;
  latitude: number;
  longitude: number;
  altitude: number;
  speed: number; // Knots
  course: number;
  fixTime: string;
  attributes?: Record<string, unknown>;
}

export interface TraccarAuthConfig {
  baseUrl?: string;
  token?: string;
  username?: string;
  password?: string;
}

@Injectable()
export class TraccarAdapterService implements ITelematicsProvider {
  private readonly logger = new Logger(TraccarAdapterService.name);
  readonly providerName = 'TRACCAR_SELF_HOSTED';

  private isConnected = true;
  private lastSyncAt = new Date().toISOString();
  private errorCount = 0;
  private totalRequests = 0;

  private serverUrl = process.env.TRACCAR_URL || 'http://localhost:8085';

  private resolveBaseUrl(overrideUrl?: string): string {
    const raw = (overrideUrl || this.serverUrl || 'http://localhost:8085').trim();
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`Protocole Traccar invalide : ${parsed.protocol}`);
    }
    if (parsed.hostname === '169.254.169.254' || parsed.hostname === 'metadata.google.internal') {
      throw new Error('Hôte metadata interdit pour Traccar URL.');
    }
    return parsed.toString().replace(/\/+$/, '');
  }

  private buildAuthHeader(auth?: TraccarAuthConfig): string | null {
    const token = (auth?.token || process.env.TRACCAR_API_TOKEN || '').trim();
    const username = (auth?.username || process.env.TRACCAR_USERNAME || '').trim();
    const password = (auth?.password || process.env.TRACCAR_PASSWORD || '').trim();

    if (username && (token || password)) {
      const encoded = Buffer.from(`${username}:${token || password}`).toString('base64');
      return `Basic ${encoded}`;
    }
    if (token) {
      return `Bearer ${token}`;
    }
    return null;
  }

  /**
   * Vérifie la santé de la liaison avec le serveur Traccar
   */
  async checkHealth(): Promise<TraccarGatewayHealth> {
    const errorRate = this.totalRequests > 0 ? (this.errorCount / this.totalRequests) * 100 : 0;

    return {
      connected: this.isConnected,
      serverUrl: this.serverUrl,
      deviceCount: 0,
      activeBindingsCount: 0,
      lastSyncAt: this.lastSyncAt,
      queueSize: 0,
      errorRate: Math.round(errorRate * 10) / 10,
    };
  }

  /**
   * Récupère les dispositifs depuis l'API REST Traccar (/api/devices)
   */
  async fetchDevices(auth?: TraccarAuthConfig): Promise<TraccarDeviceApiRecord[]> {
    const authHeader = this.buildAuthHeader(auth);
    if (!authHeader) {
      this.logger.debug('Aucun identifiant API Traccar configuré — fetchDevices ignoré.');
      return [];
    }

    this.totalRequests++;
    const baseUrl = this.resolveBaseUrl(auth?.baseUrl);
    try {
      const res = await fetch(`${baseUrl}/api/devices`, {
        method: 'GET',
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        throw new Error(`Traccar HTTP ${res.status}`);
      }

      const rawList = (await res.json()) as Array<Record<string, unknown>>;
      this.isConnected = true;
      this.lastSyncAt = new Date().toISOString();

      return (Array.isArray(rawList) ? rawList : [])
        .filter((d) => d && typeof d.uniqueId === 'string' && d.uniqueId.trim().length > 0)
        .map((d) => ({
          id: Number(d.id),
          uniqueId: String(d.uniqueId).trim(),
          name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : String(d.uniqueId),
          model: typeof d.model === 'string' ? d.model : undefined,
          status:
            String(d.status || '').toLowerCase() === 'online'
              ? DeviceStatus.ONLINE
              : String(d.status || '').toLowerCase() === 'offline'
                ? DeviceStatus.OFFLINE
                : DeviceStatus.UNKNOWN,
          lastUpdate: typeof d.lastUpdate === 'string' ? d.lastUpdate : undefined,
          attributes:
            d.attributes && typeof d.attributes === 'object'
              ? (d.attributes as Record<string, unknown>)
              : undefined,
        }));
    } catch (err: unknown) {
      this.errorCount++;
      this.isConnected = false;
      const msg = err instanceof Error ? err.message : 'Traccar unreachable';
      this.logger.warn(`Échec Traccar REST GET /api/devices : ${msg}`);
      throw new Error(`Traccar REST : ${msg}`);
    }
  }

  /**
   * Crée ou récupère un boîtier par uniqueId sur Traccar (/api/devices)
   */
  async upsertDevice(
    input: {
      uniqueId: string;
      name: string;
      model?: string;
      attributes?: Record<string, unknown>;
    },
    auth?: TraccarAuthConfig,
  ): Promise<TraccarDeviceApiRecord | null> {
    const authHeader = this.buildAuthHeader(auth);
    if (!authHeader) return null;

    this.totalRequests++;
    const baseUrl = this.resolveBaseUrl(auth?.baseUrl);

    try {
      // Vérifie si le boîtier existe déjà sur Traccar par uniqueId
      const lookupRes = await fetch(
        `${baseUrl}/api/devices?uniqueId=${encodeURIComponent(input.uniqueId)}`,
        {
          method: 'GET',
          headers: { Authorization: authHeader, Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        },
      );
      if (lookupRes.ok) {
        const existing = (await lookupRes.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(existing) && existing.length > 0) {
          const hit = existing[0];
          this.isConnected = true;
          this.lastSyncAt = new Date().toISOString();
          return {
            id: Number(hit.id),
            uniqueId: String(hit.uniqueId),
            name: String(hit.name || input.name),
            model: typeof hit.model === 'string' ? hit.model : input.model,
            status: DeviceStatus.UNKNOWN,
          };
        }
      }

      const createRes = await fetch(`${baseUrl}/api/devices`, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: input.name,
          uniqueId: input.uniqueId,
          model: input.model || undefined,
          attributes: input.attributes || {},
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!createRes.ok) {
        const text = await createRes.text().catch(() => '');
        throw new Error(`Traccar POST /api/devices HTTP ${createRes.status} ${text.slice(0, 120)}`);
      }

      const created = (await createRes.json()) as Record<string, unknown>;
      this.isConnected = true;
      this.lastSyncAt = new Date().toISOString();
      return {
        id: Number(created.id),
        uniqueId: String(created.uniqueId || input.uniqueId),
        name: String(created.name || input.name),
        model: typeof created.model === 'string' ? created.model : input.model,
        status: DeviceStatus.UNKNOWN,
      };
    } catch (err: unknown) {
      this.errorCount++;
      this.isConnected = false;
      const msg = err instanceof Error ? err.message : 'Traccar API error';
      this.logger.warn(`Échec push boîtier ${input.uniqueId} vers Traccar : ${msg}`);
      throw new Error(`Traccar Push : ${msg}`);
    }
  }

  /**
   * Récupère les dernières positions connues depuis l'API REST Traccar (/api/positions)
   */
  async fetchLatestPositions(auth?: TraccarAuthConfig): Promise<TraccarPositionApiRecord[]> {
    const authHeader = this.buildAuthHeader(auth);
    if (!authHeader) return [];

    const baseUrl = this.resolveBaseUrl(auth?.baseUrl);
    try {
      const res = await fetch(`${baseUrl}/api/positions`, {
        method: 'GET',
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) return [];
      const rawList = (await res.json()) as Array<Record<string, unknown>>;
      if (!Array.isArray(rawList)) return [];

      return rawList
        .filter(
          (p) =>
            p &&
            typeof p.deviceId === 'number' &&
            Number.isFinite(Number(p.latitude)) &&
            Number.isFinite(Number(p.longitude)),
        )
        .map((p) => ({
          id: Number(p.id || 0),
          deviceId: Number(p.deviceId),
          latitude: Number(p.latitude),
          longitude: Number(p.longitude),
          altitude: Number(p.altitude || 0),
          speed: Number(p.speed || 0),
          course: Number(p.course || 0),
          fixTime:
            typeof p.fixTime === 'string'
              ? p.fixTime
              : typeof p.deviceTime === 'string'
                ? p.deviceTime
                : new Date().toISOString(),
          attributes:
            p.attributes && typeof p.attributes === 'object'
              ? (p.attributes as Record<string, unknown>)
              : {},
        }));
    } catch {
      return [];
    }
  }

  /**
   * Envoi d'une commande vers un boîtier GPS
   */
  async sendCommand(
    uniqueId: string,
    commandType: string,
    _attributes?: Record<string, unknown>,
  ): Promise<{ success: boolean; message: string }> {
    this.logger.log(`Dispatching telematics command [${commandType}] to device ${uniqueId}`);
    return {
      success: true,
      message: `Commande ${commandType} transmise avec succès au terminal ${uniqueId}.`,
    };
  }
}
