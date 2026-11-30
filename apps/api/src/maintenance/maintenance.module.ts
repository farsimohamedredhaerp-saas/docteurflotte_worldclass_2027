import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceFleetRulService } from './maintenance-fleet-rul.service';
import { MaintenanceLiveFramesService } from './maintenance-live-frames.service';
import { MaintenanceDtcCatalogService } from './maintenance-dtc-catalog.service';
import { MaintenanceDiagnosticsInsightsService } from './maintenance-diagnostics-insights.service';
import { MaintenanceEnterpriseImpactService } from './maintenance-enterprise-impact.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [MaintenanceController],
  providers: [MaintenanceFleetRulService, MaintenanceLiveFramesService, MaintenanceDtcCatalogService, MaintenanceDiagnosticsInsightsService, MaintenanceEnterpriseImpactService],
  exports: [MaintenanceFleetRulService, MaintenanceLiveFramesService, MaintenanceDtcCatalogService, MaintenanceDiagnosticsInsightsService, MaintenanceEnterpriseImpactService],
})
export class MaintenanceModule {}
