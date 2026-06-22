import { Module } from '@nestjs/common';
import { BotSettingsService } from './bot-settings.service';
import { BotSettingsController } from './bot-settings.controller';

@Module({
  providers: [BotSettingsService],
  controllers: [BotSettingsController]
})
export class BotSettingsModule {}
