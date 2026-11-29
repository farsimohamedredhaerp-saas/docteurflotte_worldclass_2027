import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActionLifecycleService } from './action-lifecycle.service';
import { ActionsController } from './actions.controller';
import { TransactionalOutboxService } from './transactional-outbox.service';

@Global()
@Module({
  imports: [DatabaseModule, AuthModule, NotificationsModule],
  controllers: [ActionsController],
  providers: [ActionLifecycleService, TransactionalOutboxService],
  exports: [ActionLifecycleService, TransactionalOutboxService],
})
export class ActionsModule {}
