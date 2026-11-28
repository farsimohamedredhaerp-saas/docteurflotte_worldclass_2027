import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { UserRole } from '@docteurflotte/contracts';
import { JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  ComputeTruckRouteDto,
  ElevationProfileRequestDto,
  MatrixRequestDto,
  TraceRouteRequestDto,
} from './routing.dto';
import {
  MatrixResult,
  TruckRouteResult,
  ValhallaClientService,
  ValhallaHealthStatus,
} from './valhalla-client.service';
import { AlgeriaGeocodingService, GeocodingMatch } from './algeria-geocoding.service';
import { ElevationProfile } from './topographic-router';

const STRICT_PIPE = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('api/v1/routing')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RoutingController {
  constructor(
    private readonly valhallaClient: ValhallaClientService,
    private readonly geocodingService: AlgeriaGeocodingService,
  ) {}

  @Post('truck-route')
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.FINANCIAL_CONTROLLER,
    UserRole.OPERATOR,
  )
  async computeTruckRoute(
    @Body(STRICT_PIPE) dto: ComputeTruckRouteDto,
  ): Promise<TruckRouteResult> {
    return this.valhallaClient.computeTruckRoute(dto);
  }

  @Post('elevation-profile')
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.FINANCIAL_CONTROLLER,
    UserRole.OPERATOR,
  )
  async computeElevationProfile(
    @Body(STRICT_PIPE) dto: ElevationProfileRequestDto,
  ): Promise<ElevationProfile> {
    return this.valhallaClient.getElevationProfile(dto.points);
  }

  @Post('trace-route')
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.FINANCIAL_CONTROLLER,
  )
  async traceRoute(@Body(STRICT_PIPE) dto: TraceRouteRequestDto): Promise<TruckRouteResult> {
    return this.valhallaClient.traceRoute(dto.shape, dto.costing);
  }

  @Post('matrix')
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async computeMatrix(@Body(STRICT_PIPE) dto: MatrixRequestDto): Promise<MatrixResult> {
    return this.valhallaClient.getMatrix(dto.sources, dto.targets, dto.costing);
  }

  @Get('geocode')
  async geocode(
    @Query('q') query = '',
    @Query('limit') limitRaw?: string,
  ): Promise<GeocodingMatch[]> {
    const limit = limitRaw ? Number(limitRaw) : 10;
    return this.geocodingService.search(query, Number.isFinite(limit) ? limit : 10);
  }

  @Get('reverse')
  async reverseGeocode(
    @Query('lat') latRaw: string,
    @Query('lon') lonRaw: string,
  ): Promise<GeocodingMatch> {
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new BadRequestException('Paramètres lat et lon numériques obligatoires.');
    }
    return this.geocodingService.reverse(lat, lon);
  }

  @Get('health')
  async getHealth(): Promise<ValhallaHealthStatus> {
    return this.valhallaClient.checkHealth();
  }
}
