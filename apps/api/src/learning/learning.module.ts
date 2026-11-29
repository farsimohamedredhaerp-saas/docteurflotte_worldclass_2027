import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { LearningController } from './learning.controller';
import { LearningService } from './learning.service';

@Global()
@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [LearningController],
  providers: [LearningService],
  exports: [LearningService],
})
export class LearningModule {}
