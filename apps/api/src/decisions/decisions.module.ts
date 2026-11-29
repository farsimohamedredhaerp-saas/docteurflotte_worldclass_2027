import { Global, Module } from '@nestjs/common';
import { DecisionsService } from './decisions.service';
import { DecisionsController } from './decisions.controller';
import { ProactiveAnomalyDaemonService } from './services/proactive-anomaly-daemon.service';
import { ActuarialArbitrageService } from './services/actuarial-arbitrage.service';
import { SignalRuleExecutionService } from './services/signal-rule-execution.service';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';

@Global()
@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [DecisionsController],
  providers: [
    DecisionsService,
    ProactiveAnomalyDaemonService,
    ActuarialArbitrageService,
    SignalRuleExecutionService,
  ],
  exports: [
    DecisionsService,
    ProactiveAnomalyDaemonService,
    ActuarialArbitrageService,
    SignalRuleExecutionService,
  ],
})
export class DecisionsModule {}
