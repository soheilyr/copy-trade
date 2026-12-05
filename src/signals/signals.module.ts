import { Module } from '@nestjs/common';
import { SignalsService } from './signals.service';
import { SignalsController } from './signals.controller';
import { SignalParserService } from './signal-parser.service';
import { TradingModule } from '../trading/trading.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [TradingModule, NotificationsModule],
  providers: [SignalsService, SignalParserService],
  controllers: [SignalsController],
  exports: [SignalsService],
})
export class SignalsModule {}
