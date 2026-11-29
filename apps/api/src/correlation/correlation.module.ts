import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { CorrelationController } from './correlation.controller';
import { SignalCorrelationService } from './signal-correlation.service';

@Global()
@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [CorrelationController],
  providers: [SignalCorrelationService],
  exports: [SignalCorrelationService],
})
export class CorrelationModule {}
