import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { SmsUcs2OptimizerService } from '../security/sms-ucs2-optimizer.service';

export type NotificationChannel = 'EMAIL' | 'SMS' | 'WHATSAPP';
export type NotificationEventType =
  | 'ENACTA_EXPIRY_J30'
  | 'ENACTA_EXPIRY_J15'
  | 'ENACTA_EXPIRY_J7'
  | 'R1_CRITICAL_SAFETY_BLOCK'
  | 'DVIR_CRITICAL_BLOCK'
  | 'URGENT_WORK_ORDER';

export interface NotificationDispatchResult {
  id?: string;
  tenantId: string;
  channel: NotificationChannel;
  eventType: NotificationEventType;
  recipient: string;
  status: 'SENT' | 'QUEUED_OFFLINE' | 'FAILED';
  segmentsCount?: number;
  errorMessage?: string;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly smsOptimizer: SmsUcs2OptimizerService,
  ) {}

  /**
   * Validation anti-SSRF sur les passerelles externes configurées.
   */
  assertSafeGatewayUrl(rawUrl: string): URL {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new BadRequestException('URL de passerelle de notification invalide.');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new BadRequestException('Protocole de passerelle non autorisé.');
    }

    const allowInternal = process.env.ALLOW_INTERNAL_GATEWAYS === 'true';
    const host = parsed.hostname.toLowerCase();
    const isPrivateOrLocal =
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

    if (isPrivateOrLocal && !allowInternal) {
      throw new BadRequestException(`Passerelle SSRF bloquée : ${host}`);
    }

    return parsed;
  }

  async notifyEnactaExpiry(
    tenantId: string,
    params: {
      vehicleCode: string;
      daysRemaining: number;
      expiryDate: string;
      recipients: string[];
      channel?: NotificationChannel;
    },
  ): Promise<NotificationDispatchResult[]> {
    const eventType: NotificationEventType =
      params.daysRemaining <= 7
        ? 'ENACTA_EXPIRY_J7'
        : params.daysRemaining <= 15
          ? 'ENACTA_EXPIRY_J15'
          : 'ENACTA_EXPIRY_J30';

    const subject = `[ENACTA J-${params.daysRemaining}] Contrôle technique imminent — ${params.vehicleCode}`;
    const body = `Alerte réglementaire ENACTA : le véhicule ${params.vehicleCode} arrive à échéance le ${params.expiryDate} (J-${params.daysRemaining}). Planifiez le passage en centre agréé pour éviter le blocage légal.`;

    return this.dispatchMany(tenantId, {
      channel: params.channel || 'EMAIL',
      eventType,
      recipients: params.recipients,
      subject,
      body,
      metadata: {
        vehicleCode: params.vehicleCode,
        daysRemaining: params.daysRemaining,
        expiryDate: params.expiryDate,
      },
    });
  }

  async notifyCriticalSafetyBlock(
    tenantId: string,
    params: {
      vehicleCode: string;
      reason: string;
      source: 'R1' | 'DVIR';
      workOrderId?: string;
      recipients: string[];
      channel?: NotificationChannel;
    },
  ): Promise<NotificationDispatchResult[]> {
    const eventType: NotificationEventType =
      params.source === 'DVIR' ? 'DVIR_CRITICAL_BLOCK' : 'R1_CRITICAL_SAFETY_BLOCK';
    const subject = `[IMMOBILISATION ${params.source}] Véhicule ${params.vehicleCode} bloqué (UNSAFE)`;
    const body = `Sécurité critique (${params.source}) : ${params.vehicleCode} retiré du dispatch. Motif : ${params.reason}${params.workOrderId ? ` (OT #${params.workOrderId})` : ''}.`;

    return this.dispatchMany(tenantId, {
      channel: params.channel || 'EMAIL',
      eventType,
      recipients: params.recipients,
      subject,
      body,
      metadata: {
        vehicleCode: params.vehicleCode,
        source: params.source,
        workOrderId: params.workOrderId || null,
      },
    });
  }

  async notifyUrgentWorkOrder(
    tenantId: string,
    params: {
      workOrderId: string;
      vehicleCode: string;
      title: string;
      estimatedCostDzd: number;
      recipients: string[];
      channel?: NotificationChannel;
    },
  ): Promise<NotificationDispatchResult[]> {
    const subject = `[OT URGENT] ${params.vehicleCode} — ${params.title}`;
    const body = `Ordre de travail urgent #${params.workOrderId} ouvert pour ${params.vehicleCode} : ${params.title}. Estimation : ${params.estimatedCostDzd} DZD.`;

    return this.dispatchMany(tenantId, {
      channel: params.channel || 'EMAIL',
      eventType: 'URGENT_WORK_ORDER',
      recipients: params.recipients,
      subject,
      body,
      metadata: {
        workOrderId: params.workOrderId,
        vehicleCode: params.vehicleCode,
        estimatedCostDzd: params.estimatedCostDzd,
      },
    });
  }

  private async dispatchMany(
    tenantId: string,
    payload: {
      channel: NotificationChannel;
      eventType: NotificationEventType;
      recipients: string[];
      subject: string;
      body: string;
      metadata: Record<string, unknown>;
    },
  ): Promise<NotificationDispatchResult[]> {
    const results: NotificationDispatchResult[] = [];

    for (const recipient of payload.recipients) {
      const trimmed = recipient.trim();
      if (!trimmed) continue;

      let finalBody = payload.body;
      let segmentsCount: number | undefined;
      if (payload.channel === 'SMS') {
        const analysis = this.smsOptimizer.analyzeSms(payload.body);
        segmentsCount = analysis.segmentCount;
        if (!analysis.isSingleSegment && payload.metadata.vehicleCode) {
          finalBody = this.smsOptimizer.formatConciseArabicAlert(
            String(payload.metadata.vehicleCode),
            payload.eventType,
            'توقف فوري',
          );
          segmentsCount = this.smsOptimizer.analyzeSms(finalBody).segmentCount;
        }
      }

      const gatewayEnv =
        payload.channel === 'SMS'
          ? process.env.SMS_GATEWAY_URL
          : payload.channel === 'WHATSAPP'
            ? process.env.WHATSAPP_GATEWAY_URL
            : process.env.EMAIL_WEBHOOK_URL || process.env.NOTIFICATION_WEBHOOK_URL;

      let status: 'SENT' | 'QUEUED_OFFLINE' | 'FAILED' = 'QUEUED_OFFLINE';
      let providerMessageId: string | null = null;
      let errorMessage: string | undefined;

      if (gatewayEnv) {
        try {
          const safeUrl = this.assertSafeGatewayUrl(gatewayEnv);
          const response = await fetch(safeUrl.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              channel: payload.channel,
              eventType: payload.eventType,
              recipient: trimmed,
              subject: payload.subject,
              message: finalBody,
              metadata: payload.metadata,
            }),
            signal: AbortSignal.timeout(5000),
          });
          if (response.ok) {
            status = 'SENT';
            providerMessageId = `msg_${Date.now()}`;
          } else {
            status = 'FAILED';
            errorMessage = `HTTP ${response.status}`;
          }
        } catch (err: unknown) {
          status = 'FAILED';
          errorMessage = err instanceof Error ? err.message : String(err);
        }
      }

      const logId = await this.persistNotificationLog(tenantId, {
        channel: payload.channel,
        eventType: payload.eventType,
        recipient: trimmed,
        subject: payload.subject,
        body: finalBody,
        status,
        providerMessageId,
        errorMessage,
        metadata: { ...payload.metadata, segmentsCount: segmentsCount ?? null },
      });

      results.push({
        id: logId,
        tenantId,
        channel: payload.channel,
        eventType: payload.eventType,
        recipient: trimmed,
        status,
        segmentsCount,
        errorMessage,
      });
    }

    return results;
  }

  private async persistNotificationLog(
    tenantId: string,
    entry: {
      channel: NotificationChannel;
      eventType: NotificationEventType;
      recipient: string;
      subject: string;
      body: string;
      status: string;
      providerMessageId: string | null;
      errorMessage?: string;
      metadata: Record<string, unknown>;
    },
  ): Promise<string | undefined> {
    try {
      return await this.databaseService.withTenantContext(tenantId, async (client) => {
        const res = await client.query(
          `INSERT INTO critical_notifications_log (
            tenant_id, channel, event_type, recipient, subject,
            message_body, status, provider_message_id, error_message, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
          RETURNING id`,
          [
            tenantId,
            entry.channel,
            entry.eventType,
            entry.recipient,
            entry.subject,
            entry.body,
            entry.status,
            entry.providerMessageId,
            entry.errorMessage || null,
            JSON.stringify(entry.metadata),
          ],
        );
        return res.rows[0]?.id as string | undefined;
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Journal notification hors-ligne: ${msg}`);
      return undefined;
    }
  }

  async listLogs(tenantId: string): Promise<any[]> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, channel, event_type, recipient, subject, message_body, status, error_message, metadata, created_at
         FROM critical_notifications_log
         ORDER BY created_at DESC
         LIMIT 100`,
      );
      return res.rows;
    });
  }
}

