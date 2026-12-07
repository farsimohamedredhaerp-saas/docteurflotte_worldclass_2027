import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { UserRole } from '@docteurflotte/contracts';
import { AuthenticatedRequest, JwtAuthGuard } from '../../auth/auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { TelemetryNormalizerService } from '../services/telemetry-normalizer.service';
import { TelemetryStorageService } from '../services/telemetry-storage.service';
import { OperationalEvidenceService } from '../../evidence/operational-evidence.service';
import {
  CanonicalTelemetryEvent,
  Mode0VirtualIngestionDto,
  TraccarWebhookRequestDto,
} from '../dto/telemetry-ingestion.dto';
import * as crypto from 'crypto';

@Controller(['api/v1/ingest', 'api/v1/telemetry/ingest'])
export class TelemetryIngestionController {
  private readonly logger = new Logger(TelemetryIngestionController.name);

  constructor(
    private readonly normalizer: TelemetryNormalizerService,
    private readonly storage: TelemetryStorageService,
    @Optional() private readonly evidenceService?: OperationalEvidenceService,
  ) {}

  private verifyWebhookSecret(
    providedToken: string | undefined,
    expectedSecret: string | undefined,
    expectedTokenHash: string | null | undefined,
    sourceName: string,
  ): void {
    const cleanEnvSecret = expectedSecret?.trim() || undefined;
    const cleanDbHash = expectedTokenHash?.trim() || undefined;

    if (!cleanEnvSecret && !cleanDbHash) {
      // Fail-closed en production : sans secret configuré (env ou Admin DB), le webhook est refusé.
      if (process.env.NODE_ENV === 'production') {
        throw new UnauthorizedException(
          `Webhook ${sourceName} désactivé : secret non configuré côté serveur.`,
        );
      }
      return;
    }

    if (!providedToken) {
      throw new UnauthorizedException(`Jeton webhook ${sourceName} manquant.`);
    }

    const cleanProvided = providedToken.replace(/^(FlespiToken|Bearer)\s+/i, '').trim();
    const providedHash = crypto.createHash('sha256').update(cleanProvided).digest('hex');

    let authorized = false;
    if (cleanDbHash) {
      const hashA = Buffer.from(providedHash);
      const hashB = Buffer.from(cleanDbHash);
      if (hashA.length === hashB.length && crypto.timingSafeEqual(hashA, hashB)) {
        authorized = true;
      }
    }

    if (!authorized && cleanEnvSecret) {
      const bufA = Buffer.from(cleanProvided);
      const bufB = Buffer.from(cleanEnvSecret);
      if (bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB)) {
        authorized = true;
      }
    }

    if (!authorized) {
      throw new UnauthorizedException(`Jeton webhook ${sourceName} invalide.`);
    }
  }

  private extractFlespiMessages(payload: unknown): Record<string, unknown>[] {
    let rawList: unknown[];

    if (Array.isArray(payload)) {
      // Format natif Flespi HTTP Stream : [{ "ident": "...", ... }, ...]
      rawList = payload;
    } else if (payload && typeof payload === 'object') {
      const obj = payload as Record<string, unknown>;
      if (Array.isArray(obj.messages)) {
        // Format encapsulé : { "messages": [ ... ] }
        rawList = obj.messages;
      } else if (obj.ident !== undefined || obj['device.ident'] !== undefined) {
        // Format objet unique : { "ident": "...", ... }
        rawList = [obj];
      } else {
        throw new BadRequestException(
          'Payload Flespi invalide : tableau JSON, objet { messages: [...] } ou message avec ident attendu.',
        );
      }
    } else {
      throw new BadRequestException('Payload Flespi invalide : JSON objet ou tableau requis.');
    }

    if (rawList.length > 500) {
      throw new BadRequestException('Lot Flespi trop volumineux (max 500 messages par requête).');
    }

    return rawList.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item),
    );
  }

  @Post(['webhooks/traccar', 'traccar-webhook'])
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  async ingestTraccarWebhook(
    @Body() payload: TraccarWebhookRequestDto,
    @Headers('x-traccar-signature') traccarToken?: string,
    @Headers('authorization') authHeader?: string,
  ): Promise<CanonicalTelemetryEvent | { ignored: true; reason: string }> {
    const gwConfig =
      typeof this.storage.getGatewayRuntimeConfig === 'function'
        ? await this.storage.getGatewayRuntimeConfig('TRACCAR_SELF_HOSTED')
        : null;

    if (gwConfig && !gwConfig.ingestionEnabled) {
      throw new ServiceUnavailableException(
        'Passerelle Traccar Self-Hosted désactivée dans les paramètres Admin.',
      );
    }

    this.verifyWebhookSecret(
      traccarToken || authHeader,
      process.env.TRACCAR_WEBHOOK_SECRET,
      gwConfig?.webhookTokenHash,
      'Traccar',
    );

    const imei = payload?.device?.uniqueId?.trim();
    if (!imei || imei.length < 3) {
      throw new BadRequestException('Identifiant IMEI Traccar invalide ou manquant.');
    }

    // Traccar (event.forward.enable=true) peut émettre des événements sans position GPS
    if (!payload.position && payload.event) {
      return { ignored: true, reason: 'event_without_position' };
    }

    if (payload.position) {
      const { latitude, longitude, fixTime } = payload.position;
      if (
        (latitude !== undefined && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
        (longitude !== undefined && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))
      ) {
        await this.evidenceService
          ?.quarantineTelemetry({
            provider: 'TRACCAR',
            externalDeviceId: imei,
            quarantineReason: 'INVALID_COORDINATES',
            rawPayload: payload as unknown as Record<string, unknown>,
          })
          .catch(() => null);
        throw new BadRequestException('Coordonnées GPS Traccar invalides.');
      }
      if (fixTime !== undefined) {
        const parsedTs = new Date(fixTime).getTime();
        if (!Number.isFinite(parsedTs)) {
          await this.evidenceService
            ?.quarantineTelemetry({
              provider: 'TRACCAR',
              externalDeviceId: imei,
              quarantineReason: 'INVALID_TIMESTAMP',
              rawPayload: payload as unknown as Record<string, unknown>,
            })
            .catch(() => null);
          throw new BadRequestException('Horodatage fixTime Traccar invalide.');
        }
      }
    }

    const resolved = await this.storage.resolveImeiToVehicle(imei);
    if (!resolved) {
      const diag =
        typeof this.storage.resolveImeiDiagnostic === 'function'
          ? await this.storage.resolveImeiDiagnostic(imei)
          : null;
      if (diag?.status === 'DB_ERROR') {
        throw new ServiceUnavailableException(diag.messageFr);
      }
      const quarantineReason = diag?.status || 'UNBOUND_OR_UNKNOWN_DEVICE';
      const detailMessage =
        diag?.messageFr || `Module GPS ${imei} non embarqué ou non provisionné sur un véhicule actif.`;
      await this.evidenceService
        ?.quarantineTelemetry({
          provider: 'TRACCAR',
          tenantId: diag?.tenantId,
          externalDeviceId: imei,
          quarantineReason,
          rawPayload: payload as unknown as Record<string, unknown>,
        })
        .catch(() => null);
      throw new HttpException(detailMessage, HttpStatus.NOT_FOUND);
    }

    let event = this.normalizer.fromTraccarWebhook(
      payload,
      resolved.tenantId,
      resolved.vehicleId,
    );

    if (
      gwConfig &&
      (!gwConfig.canDecodingEnabled || gwConfig.ingestionMode === 'GPS_ONLY') &&
      typeof this.normalizer.stripCanFieldsForGpsOnly === 'function'
    ) {
      event = this.normalizer.stripCanFieldsForGpsOnly(event);
    }

    if (typeof this.storage.claimIngestionIdempotency === 'function') {
      const eventId = String(payload.position?.id ?? payload.position?.fixTime ?? event.time);
      const isFresh = await this.storage.claimIngestionIdempotency({
        provider: 'TRACCAR',
        externalDeviceId: imei,
        eventId,
        tenantId: resolved.tenantId,
        vehicleId: resolved.vehicleId,
      });
      if (!isFresh) {
        return event;
      }
    }

    if (typeof this.storage.enqueueCanonicalEvent === 'function') {
      await this.storage.enqueueCanonicalEvent(event);
    } else {
      await this.storage.persistCanonicalEvent(event);
    }
    return event;
  }

  @Post('webhooks/flespi')
  async ingestFlespiFailoverStream(
    @Body() payload: unknown,
    @Headers('x-flespi-token') token?: string,
    @Headers('authorization') authHeader?: string,
  ): Promise<CanonicalTelemetryEvent[]> {
    const gwConfig =
      typeof this.storage.getGatewayRuntimeConfig === 'function'
        ? await this.storage.getGatewayRuntimeConfig('FLESPI_FAILOVER')
        : null;

    if (gwConfig && !gwConfig.ingestionEnabled) {
      throw new ServiceUnavailableException(
        'Passerelle Flespi désactivée dans les paramètres Admin.',
      );
    }

    this.verifyWebhookSecret(
      token || authHeader,
      process.env.FLESPI_WEBHOOK_TOKEN,
      gwConfig?.webhookTokenHash,
      'Flespi',
    );

    const messages = this.extractFlespiMessages(payload);
    const normalizedEvents: CanonicalTelemetryEvent[] = [];
    let rejectedInvalidCount = 0;
    let rejectedUnboundCount = 0;
    const gpsOnlyMode =
      Boolean(gwConfig) &&
      (!gwConfig!.canDecodingEnabled || gwConfig!.ingestionMode === 'GPS_ONLY');

    for (const msg of messages) {
      const imei =
        typeof this.normalizer.extractFlespiImei === 'function'
          ? this.normalizer.extractFlespiImei(msg)
          : String(msg.ident ?? msg['device.ident'] ?? '').trim();

      if (!imei) {
        rejectedInvalidCount++;
        await this.evidenceService
          ?.quarantineTelemetry({
            provider: 'FLESPI',
            quarantineReason: 'MISSING_IMEI',
            rawPayload: msg,
          })
          .catch(() => null);
        continue;
      }

      if (typeof this.normalizer.validateFlespiMessage === 'function') {
        const validation = this.normalizer.validateFlespiMessage(msg);
        if (!validation.valid) {
          rejectedInvalidCount++;
          await this.evidenceService
            ?.quarantineTelemetry({
              provider: 'FLESPI',
              externalDeviceId: imei,
              quarantineReason: validation.reason || 'INVALID_FLESPI_MESSAGE',
              rawPayload: msg,
            })
            .catch(() => null);
          this.logger.warn(
            `Trame Flespi rejetée [${validation.reason}] pour IMEI ${imei.slice(0, 6)}***`,
          );
          continue;
        }
      }

      const resolved = await this.storage.resolveImeiToVehicle(imei);
      if (!resolved) {
        const diag =
          typeof this.storage.resolveImeiDiagnostic === 'function'
            ? await this.storage.resolveImeiDiagnostic(imei)
            : null;
        if (diag?.status === 'DB_ERROR') {
          throw new ServiceUnavailableException(diag.messageFr);
        }
        rejectedUnboundCount++;
        const quarantineReason = diag?.status || 'UNBOUND_OR_UNKNOWN_DEVICE';
        await this.evidenceService
          ?.quarantineTelemetry({
            provider: 'FLESPI',
            tenantId: diag?.tenantId,
            externalDeviceId: imei,
            quarantineReason,
            rawPayload: msg,
          })
          .catch(() => null);
        this.logger.warn(
          diag?.messageFr
            ? `Trame Flespi ignorée : ${diag.messageFr}`
            : `Trame Flespi ignorée (module GPS non embarqué sur un véhicule ou inconnu) pour IMEI ${imei.slice(0, 6)}***`,
        );
        continue;
      }

      let event = this.normalizer.fromFlespiMessage(msg, resolved.tenantId, resolved.vehicleId);
      if (gpsOnlyMode && typeof this.normalizer.stripCanFieldsForGpsOnly === 'function') {
        event = this.normalizer.stripCanFieldsForGpsOnly(event);
      }
      if (typeof this.storage.claimIngestionIdempotency === 'function') {
        const eventId = String(msg['id'] ?? msg['server.timestamp'] ?? msg['timestamp'] ?? event.time);
        const isFresh = await this.storage.claimIngestionIdempotency({
          provider: 'FLESPI',
          externalDeviceId: imei,
          eventId,
          tenantId: resolved.tenantId,
          vehicleId: resolved.vehicleId,
        });
        if (!isFresh) continue;
      }
      normalizedEvents.push(event);
    }

    if (normalizedEvents.length > 0) {
      if (typeof this.storage.enqueueCanonicalEventBatch === 'function') {
        await this.storage.enqueueCanonicalEventBatch(normalizedEvents);
      } else {
        await this.storage.persistCanonicalEventBatch(normalizedEvents);
      }
    }

    if (rejectedInvalidCount > 0 || rejectedUnboundCount > 0) {
      this.logger.debug(
        `Lot Flespi traité : ${normalizedEvents.length} acceptées, ${rejectedUnboundCount} non appairées, ${rejectedInvalidCount} invalides.`,
      );
    }

    return normalizedEvents;
  }

  @Post(['mode0-virtual', 'mode0'])
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.TECHNICIAN,
    UserRole.OPERATOR,
  )
  async ingestMode0VirtualEvent(
    @Req() req: AuthenticatedRequest,
    @Body() body: Mode0VirtualIngestionDto,
  ): Promise<CanonicalTelemetryEvent> {
    if (!req.tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis pour l’ingestion Mode 0.');
    }
    const event = this.normalizer.fromMode0VirtualEvent(body, req.tenantId);
    await this.storage.persistCanonicalEvent(event);
    return event;
  }
}
