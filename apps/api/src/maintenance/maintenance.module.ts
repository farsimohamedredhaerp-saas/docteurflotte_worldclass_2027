import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceFleetRulService } from './maintenance-fleet-rul.service';

@Module({
  imports: [DatabaseModule],
  controllers: [MaintenanceController],
  providers: [MaintenanceFleetRulService],
  exports: [MaintenanceFleetRulService],
})
export class MaintenanceModule {}
