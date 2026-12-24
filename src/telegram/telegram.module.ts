import { Module } from '@nestjs/common';
import { TelegramService } from './telegram.service';
import { TelegramController } from './telegram.controller';
import { SignalsModule } from '../signals/signals.module';
import { NotificationsModule } from 'src/notifications/notifications.module';

@Module({
  imports: [SignalsModule,NotificationsModule ],
  providers: [TelegramService],
  controllers: [TelegramController],
})
export class TelegramModule {}
