import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TradeExecutionService } from '../trading/trade-execution.service';
import { SignalParseError, SignalParserService } from './signal-parser.service';
import { TelegramSignalEnvelope } from './signal.types';
import { AdminNotifierService } from '../notifications/admin-notifier.service';

@Injectable()
export class SignalsService {
  private readonly logger = new Logger(SignalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly parser: SignalParserService,
    private readonly execution: TradeExecutionService,
    private readonly notifier: AdminNotifierService,
  ) {}

  isPotentialSignal(text: string): boolean {
    return this.parser.isPotentialSignal(text);
  }

  async processTelegramMessage(envelope: TelegramSignalEnvelope) {
    const channel = await this.prisma.signalChannel.findUnique({
      where: { id: envelope.channelId },
    });
    if (!channel?.isActive)
      return { ignored: true, reason: 'Channel is inactive' };

    const existing = await this.prisma.signalMessage.findUnique({
      where: {
        signalChannelId_telegramMessageId: {
          signalChannelId: channel.id,
          telegramMessageId: envelope.messageId,
        },
      },
    });
    console.log(existing);
    if (existing) return { duplicate: true, signalMessageId: existing.id };

    const message = await this.prisma.signalMessage.create({
      data: {
        signalChannelId: channel.id,
        telegramMessageId: envelope.messageId,
        rawMessage: envelope.text,
        status: 'RECEIVED',
        events: {
          create: {
            type: 'SIGNAL_RECEIVED',
            message: 'Telegram message accepted for parsing',
          },
        },
      },
    });

    try {
      console.log(envelope);
      const signal = this.parser.parse(envelope.text);
      await this.prisma.signalMessage.update({
        where: { id: message.id },
        data: {
          pair: signal.symbol,
          position: signal.side,
          entryPrice: signal.entryPrice,
          stopLoss: signal.stopLoss,
          takeProfits: signal.takeProfits,
          status: 'PARSED',
          parsedSignal: {
            create: {
              symbol: signal.symbol,
              side: signal.side,
              orderType: signal.orderType,
              entryPrice: signal.entryPrice,
              entryMin: signal.entryMin,
              entryMax: signal.entryMax,
              stopLoss: signal.stopLoss,
              takeProfits: signal.takeProfits,
              leverage: signal.leverage,
              parserVersion: signal.parserVersion,
              rawParsedData: this.json(signal),
            },
          },
          events: {
            create: {
              type: 'SIGNAL_PARSED',
              message: `Parsed ${signal.side} ${signal.symbol}`,
              payload: this.json(signal),
            },
          },
        },
      });
      console.log('signal', signal, 'channel', channel);

      // if (!channel.autoTradeEnabled) {
      //   return {
      //     signalMessageId: message.id,
      //     parsed: signal,
      //     autoTrade: false,
      //   };
      // }

      const trade = await this.execution.execute(
        message.id,
        channel.userId,
        signal,
      );
      return {
        signalMessageId: message.id,
        parsed: signal,
        autoTrade: true,
        trade,
      };
    } catch (error) {
      console.log('err', error);
      if (error instanceof SignalParseError) {
        await this.prisma.signalMessage.update({
          where: { id: message.id },
          data: {
            status: 'REJECTED',
            errorMessage: error.message,
            events: {
              create: { type: 'SIGNAL_REJECTED', message: error.message },
            },
          },
        });
        return {
          signalMessageId: message.id,
          rejected: true,
          reason: error.message,
        };
      }
      this.logger.error(`Signal ${message.id} failed`, error);
      const failure = error instanceof Error ? error.message : String(error);
      const current = await this.prisma.signalMessage.findUnique({
        where: { id: message.id },
        select: { status: true },
      });
      if (current?.status !== 'ORDER_FAILED') {
        await this.prisma.signalMessage.update({
          where: { id: message.id },
          data: {
            status: 'ORDER_FAILED',
            errorMessage: failure,
            events: {
              create: { type: 'RISK_REJECTED', message: failure },
            },
          },
        });
        await this.notifier
          .notify(
            `❌ Signal rejected for ${message.pair ?? 'unknown symbol'}: ${failure}`,
          )
          .catch((notificationError) =>
            this.logger.error('Admin notification failed', notificationError),
          );
      }
      throw error;
    }
  }

  async getSignal(id: number) {
    return this.prisma.signalMessage.findUnique({
      where: { id },
      include: {
        parsedSignal: true,
        tradeOrders: true,
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  private json(value: unknown): any {
    return JSON.parse(JSON.stringify(value));
  }
}
