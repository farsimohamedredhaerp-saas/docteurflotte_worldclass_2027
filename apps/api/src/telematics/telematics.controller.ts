import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Optional,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { TelematicsService } from './telematics.service';
import { TelemetryStorageService } from '../fleet-intelligence/services/telemetry-storage.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import {
  AssetDeviceBinding,
  BindDeviceDto,
  FleetLiveAsset,
  IngestPositionDto,
  RegisterDeviceDto,
  TelematicsDevice,
  TelematicsSyncReport,
  TraccarGatewayHealth,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('telematics')
@UseGuards(JwtAuthGuard)
export class TelematicsController {
  constructor(
    private readonly telematicsService: TelematicsService,
    @Optional() private readonly telemetryStorage?: TelemetryStorageService,
  ) { }

  @Post('devices')
  async registerDevice(
    @Req() req: AuthenticatedRequest,
    @Body() dto: RegisterDeviceDto,
  ): Promise<TelematicsDevice> {
    if (req.user?.role !== UserRole.PLATFORM_ADMIN) {
      throw new ForbiddenException(
        "L'attribution d'un boîtier GPS à une organisation est strictement réservée à l'administrateur SaaS.",
      );
    }
    return this.telematicsService.registerDevice(req.tenantId, dto, req.user?.email);
  }

  @Post('sync')
  async syncFromGateways(@Req() req: AuthenticatedRequest): Promise<TelematicsSyncReport> {
    if (req.user?.role !== UserRole.PLATFORM_ADMIN) {
      throw new ForbiddenException(
        "La synchronisation directe des boîtiers depuis les passerelles est réservée à l'administrateur SaaS.",
      );
    }
    return this.telematicsService.syncFromGateways(req.tenantId);
  }

  @Get('devices')
  async listDevices(@Req() req: AuthenticatedRequest): Promise<TelematicsDevice[]> {
    return this.telematicsService.listDevices(req.tenantId);
  }

  @Post('bindings')
  async bindDevice(
    @Req() req: AuthenticatedRequest,
    @Body() dto: BindDeviceDto,
  ): Promise<AssetDeviceBinding> {
    return this.telematicsService.bindDeviceToAsset(
      req.tenantId,
      dto.assetId,
      dto.deviceId,
      req.user?.email,
    );
  }

  @Delete('bindings/:id')
  async unbindDevice(
    @Req() req: AuthenticatedRequest,
    @Param('id') bindingId: string,
  ): Promise<{ success: boolean; message: string }> {
    await this.telematicsService.unbindDevice(req.tenantId, bindingId);
    return { success: true, message: 'Appairage dissocié avec succès.' };
  }

  @Get('bindings')
  async listBindings(@Req() req: AuthenticatedRequest): Promise<AssetDeviceBinding[]> {
    return this.telematicsService.listBindings(req.tenantId);
  }

  @Post('positions')
  async ingestPosition(
    @Req() req: AuthenticatedRequest,
    @Body() dto: IngestPositionDto,
  ) {
    return this.telematicsService.ingestPosition(req.tenantId, dto);
  }

  @Get('fleet-live')
  async getFleetLive(@Req() req: AuthenticatedRequest): Promise<FleetLiveAsset[]> {
    return this.telematicsService.getFleetLive(req.tenantId);
  }

  /**
   * Flux temps réel SSE multi-boîtiers isolé par tenant (Header Bearer JWT).
   */
  @Get('stream')
  streamLiveTelemetry(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ): void {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const unsubscribe =
      this.telemetryStorage?.subscribeTenantTelemetry(req.tenantId, (events) => {
        try {
          res.write(`event: telemetry\ndata: ${JSON.stringify(events)}\n\n`);
        } catch {
          // client fermé
        }
      }) || (() => {});

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        // ignore
      }
    }, 15000);

    const cleanup = () => {
      clearInterval(keepAlive);
      unsubscribe();
      try {
        res.end();
      } catch {
        // ignore
      }
    };

    if (typeof (req as unknown as { on?: (e: string, cb: () => void) => void }).on === 'function') {
      (req as unknown as { on: (e: string, cb: () => void) => void }).on('close', cleanup);
    }
  }

  @Get('health')
  async getHealth(@Req() req: AuthenticatedRequest): Promise<TraccarGatewayHealth> {
    return this.telematicsService.getGatewayHealth(req.tenantId);
  }
}
