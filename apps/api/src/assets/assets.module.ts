import { Module } from '@nestjs/common';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { TelematicsModule } from '../telematics/telematics.module';
import { FleetIntelligenceModule } from '../fleet-intelligence/fleet-intelligence.module';

@Module({
  imports: [DatabaseModule, AuthModule, TelematicsModule, FleetIntelligenceModule],
  controllers: [AssetsController],
  providers: [AssetsService],
  exports: [AssetsService],
})
export class AssetsModule {}
