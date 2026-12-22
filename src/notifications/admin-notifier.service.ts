import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class AdminNotifierService {
  private readonly logger = new Logger(AdminNotifierService.name);

  constructor(private readonly config: ConfigService) {}

  async notify(message: string): Promise<boolean> {
    const token = this.config.get<string>('TELEGRAM_ADMIN_BOT_TOKEN');
    const chatId = this.config.get<string>('TELEGRAM_ADMIN_CHAT_ID');

    if (!token || !chatId) {
      this.logger.warn('Admin notification not configured');
      return false;
    }

    try {
      await axios.post(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          chat_id: chatId,
          text: message,
          parse_mode: 'HTML',
        },
        { timeout: 10_000 },
      );

      return true;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        this.logger.error(
          `Telegram API error: ${JSON.stringify(error.response?.data)}`,
        );
      } else {
        this.logger.error(error);
      }

      return false;
    }
  }
}
