import { Module } from '@nestjs/common';
import { TelematicsService } from './telematics.service';
import { TelematicsController } from './telematics.controller';
import { TraccarAdapterService } from './traccar-adapter.service';
import { TelemetryWorkerService } from './telemetry-worker.service';
import { GatewaySyncService } from './gateway-sync.service';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { DigitalTwinModule } from '../digital-twin/digital-twin.module';
import { FleetIntelligenceModule } from '../fleet-intelligence/fleet-intelligence.module';

@Module({
  imports: [DatabaseModule, AuthModule, DigitalTwinModule, FleetIntelligenceModule],
  controllers: [TelematicsController],
  providers: [TelematicsService, TraccarAdapterService, TelemetryWorkerService, GatewaySyncService],
  exports: [TelematicsService, TraccarAdapterService, TelemetryWorkerService, GatewaySyncService],
})
export class TelematicsModule {}
