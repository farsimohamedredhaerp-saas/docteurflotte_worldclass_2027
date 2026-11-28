import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { SmsUcs2OptimizerService } from '../security/sms-ucs2-optimizer.service';
import { NotificationService } from './notification.service';
import { NotificationsController } from './notifications.controller';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [NotificationsController],
  providers: [NotificationService, SmsUcs2OptimizerService],
  exports: [NotificationService],
})
export class NotificationsModule {}

