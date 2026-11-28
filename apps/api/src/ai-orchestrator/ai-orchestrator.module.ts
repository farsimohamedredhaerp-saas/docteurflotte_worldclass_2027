import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AiOrchestratorController } from './ai-orchestrator.controller';
import { DeterministicFleetToolsService } from './services/deterministic-fleet-tools.service';
import { DraftActionManagerService } from './services/draft-action-manager.service';
import { QwenOrchestratorService } from './services/qwen-orchestrator.service';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [AiOrchestratorController],
  providers: [
    DeterministicFleetToolsService,
    DraftActionManagerService,
    QwenOrchestratorService,
  ],
  exports: [
    DeterministicFleetToolsService,
    DraftActionManagerService,
    QwenOrchestratorService,
  ],
})
export class AiOrchestratorModule {}

