import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { RiskModule } from '../risk/risk.module';
import { ToobitModule } from '../toobit/toobit.module';
import { TradeExecutionService } from './trade-execution.service';

@Module({
  imports: [RiskModule, ToobitModule, NotificationsModule],
  providers: [TradeExecutionService],
  exports: [TradeExecutionService],
})
export class TradingModule {}
