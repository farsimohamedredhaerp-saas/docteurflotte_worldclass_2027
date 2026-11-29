import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { ControlCasesController } from './control-cases.controller';
import { ControlCasesService } from './control-cases.service';

@Global()
@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ControlCasesController],
  providers: [ControlCasesService],
  exports: [ControlCasesService],
})
export class ControlCasesModule {}
