import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { UsersModule } from './users/users.module';
import { BotSettingsModule } from './bot-settings/bot-settings.module';
import { TelegramModule } from './telegram/telegram.module';
import { SignalsModule } from './signals/signals.module';
import { ToobitModule } from './toobit/toobit.module';
import { RiskModule } from './risk/risk.module';
import { NotificationsModule } from './notifications/notifications.module';
import { TradingModule } from './trading/trading.module';

@Module({
  imports: [
    PrismaModule,
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    UsersModule,
    BotSettingsModule,
    TelegramModule,
    SignalsModule,
    ToobitModule,
    RiskModule,
    NotificationsModule,
    TradingModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
