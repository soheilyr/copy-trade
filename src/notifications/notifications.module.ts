import { Module } from '@nestjs/common';
import { AdminNotifierService } from './admin-notifier.service';

@Module({
  providers: [AdminNotifierService],
  exports: [AdminNotifierService],
})
export class NotificationsModule {}
