import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceFleetRulService } from './maintenance-fleet-rul.service';
import { MaintenanceLiveFramesService } from './maintenance-live-frames.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [MaintenanceController],
  providers: [MaintenanceFleetRulService, MaintenanceLiveFramesService],
  exports: [MaintenanceFleetRulService, MaintenanceLiveFramesService],
})
export class MaintenanceModule {}
