import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RouteCacheService } from './route-cache.service';
import { ValhallaClientService } from './valhalla-client.service';
import { AlgeriaGeocodingService } from './algeria-geocoding.service';
import { RoutingController } from './routing.controller';

@Module({
  imports: [AuthModule],
  controllers: [RoutingController],
  providers: [RouteCacheService, ValhallaClientService, AlgeriaGeocodingService],
  exports: [RouteCacheService, ValhallaClientService, AlgeriaGeocodingService],
})
export class RoutingModule {}
