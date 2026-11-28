import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { EvidenceController } from './evidence.controller';
import { OperationalEvidenceService } from './operational-evidence.service';

@Global()
@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [EvidenceController],
  providers: [OperationalEvidenceService],
  exports: [OperationalEvidenceService],
})
export class EvidenceModule {}
