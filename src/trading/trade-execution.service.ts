import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RiskEngineService } from '../risk/risk-engine.service';
import { NormalizedSignal } from '../signals/signal.types';
import { ToobitService } from '../toobit/toobit.service';
import { AdminNotifierService } from '../notifications/admin-notifier.service';

@Injectable()
export class TradeExecutionService {
  private readonly logger = new Logger(TradeExecutionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly riskEngine: RiskEngineService,
    private readonly toobit: ToobitService,
    private readonly notifier: AdminNotifierService,
  ) {}

  async execute(
    signalMessageId: number,
    userId: string,
    signal: NormalizedSignal,
  ) {
    // const settings = await this.prisma.botSetting.findUnique({
    //   where: { userId },
    // });
    // if (!settings?.tradeEnabled) {
    //   throw new Error('Automated trading is disabled');
    // }
    const settings = {
      tradeEnabled: true, // master switch (default is false)
      defaultLeverage: 5, // used when the signal has no leverage

      riskPercent: 1, // risk 1% of equity per trade
      maxOpenTrades: 3,
      maxTotalExposurePercent: 50, // total position value <= 50% of equity
      maxSymbolExposurePercent: 20, // one symbol <= 20% of equity
      maxEntryDeviationPercent: 0.2, // skip if price is >0.2% from signal entry
      minRewardRiskRatio: 1.5, // skip if TP1 / SL distance is below 1.5
      fillTimeoutSeconds: 30,
      marginType: 'ISOLATED',

      useFixedQuantity: false, // true = ignore risk sizing
      fixedQuantityUsdt: null, // e.g. 20 when useFixedQuantity is true
    };
    // const exchangeAccount = await this.prisma.exchangeAccount.findFirst({
    //   where: { userId, exchange: 'TOOBIT', isActive: true },
    //   orderBy: { createdAt: 'asc' },
    // });
    const exchangeAccount = {
      id: 'a',
      apiKey:
        'IySx70kp6yz08RXySxQmDdy7a4byPq6BoM8WVKCE9Brmr8UmAUR7x2fdsyIfF3XD',
      apiSecret:
        '8Uv3VmgB13rArOCiBdBCR2gjlYwSyvIX2IRJMRuUSlV7Tjv0OPqMBy3YHLu0buzM',
    };
    if (!exchangeAccount)
      throw new Error('No active Toobit account is configured');

    const credentials = {
      apiKey: exchangeAccount.apiKey,
      apiSecret: exchangeAccount.apiSecret,
    };
    const [market, account] = await Promise.all([
      this.toobit.getMarketSnapshot(signal.symbol),
      this.toobit.getAccountSnapshot(credentials, signal.symbol),
    ]);
    const leverage = signal.leverage ?? settings.defaultLeverage;
    if (!Number.isInteger(leverage) || leverage < 1 || leverage > 125) {
      throw new Error('Leverage must be an integer between 1 and 125');
    }
    console.log('heeeey', account.availableBalance, market.price);
    const decision = this.riskEngine.evaluate({
      signal,
      marketPrice: market.price,
      equity: account.equity,
      availableBalance: account.availableBalance,
      openTradeCount: account.openTradeCount,
      totalExposure: account.totalExposure,
      symbolExposure: account.symbolExposure,
      symbolRules: market.rules,
      settings: {
        riskPercent: Number(settings?.riskPercent),
        maxOpenTrades: settings.maxOpenTrades,
        maxTotalExposurePercent: Number(settings.maxTotalExposurePercent),
        maxSymbolExposurePercent: Number(settings.maxSymbolExposurePercent),
        maxEntryDeviationPercent: Number(settings.maxEntryDeviationPercent),
        minRewardRiskRatio: Number(settings.minRewardRiskRatio),
        defaultLeverage: leverage,
        useFixedQuantity: settings.useFixedQuantity,
        fixedQuantityUsdt: settings.fixedQuantityUsdt
          ? Number(settings.fixedQuantityUsdt)
          : undefined,
      },
    });
    console.log('decision', decision);
    const clientOrderId = `ct_${signalMessageId}_${Date.now()}`;
    const tradeOrder = await this.prisma.tradeOrder.create({
      data: {
        signalMessage: { connect: { id: signalMessageId } },
        parsedSignal: { connect: { signalMessageId } },
        exchangeAccount: { connect: { id: exchangeAccount.id } },
        symbol: signal.symbol,
        side: signal.side,
        orderType: 'MARKET',
        quantity: decision.quantity,
        price: decision.entryPrice,
        stopLoss: signal.stopLoss,
        takeProfit: decision.takeProfit,
        leverage: decision.leverage,
        riskAmount: decision.riskAmount,
        notionalValue: decision.notionalValue,
        clientOrderId,
        events: {
          create: {
            signalMessageId,
            type: 'RISK_APPROVED',
            message: 'Final risk and exposure checks passed',
            payload: this.json({
              ...decision,
              equity: account.equity,
              availableBalance: account.availableBalance,
            }),
          },
        },
      },
    });

    try {
      await this.prisma.signalMessage.update({
        where: { id: signalMessageId },
        data: { status: 'EXECUTING' },
      });
      await this.toobit.setLeverage(
        credentials,
        signal.symbol,
        decision.leverage,
      );
      await this.event(signalMessageId, tradeOrder.id, 'LEVERAGE_SET', {
        leverage: decision.leverage,
        marginType: settings.marginType,
      });

      const placed = await this.toobit.placeProtectedMarketOrder(credentials, {
        symbol: signal.symbol,
        side: signal.side === 'LONG' ? 'BUY_OPEN' : 'SELL_OPEN',
        quantity: decision.quantity,
        clientOrderId,
        stopLoss: signal.stopLoss,
        takeProfit: decision.takeProfit,
      });
      await this.prisma.$transaction([
        this.prisma.tradeOrder.update({
          where: { id: tradeOrder.id },
          data: {
            exchangeOrderId: placed.orderId,
            status: 'PLACED',
            placedAt: new Date(),
          },
        }),
        this.prisma.signalMessage.update({
          where: { id: signalMessageId },
          data: { status: 'ORDER_PLACED', orderId: placed.orderId },
        }),
        this.prisma.tradeEvent.create({
          data: {
            signalMessageId,
            tradeOrderId: tradeOrder.id,
            type: 'ENTRY_SUBMITTED',
            message: 'Protected entry order submitted',
            payload: this.json(placed.raw),
          },
        }),
      ]);

      const fill = await this.toobit.waitForFill(
        credentials,
        signal.symbol,
        placed.orderId,
        settings.fillTimeoutSeconds * 1_000,
      );
      await this.prisma.tradeOrder.update({
        where: { id: tradeOrder.id },
        data: {
          status: 'FILLED',
          averageFillPrice: fill.averagePrice,
          quantity: fill.executedQuantity,
          filledAt: new Date(),
          events: {
            create: {
              signalMessageId,
              type: 'ENTRY_FILLED',
              message: 'Entry fill confirmed',
              payload: this.json(fill.raw),
            },
          },
        },
      });

      const protection = await this.toobit.verifyProtection(
        credentials,
        signal.symbol,
        signal.side,
        fill.executedQuantity,
        signal.stopLoss,
        decision.takeProfit,
      );
      if (!protection.stopLossPresent || !protection.takeProfitPresent) {
        await this.toobit.emergencyClose(
          credentials,
          signal.symbol,
          signal.side,
        );
        throw new Error(
          'Protection verification failed; position was emergency-closed',
        );
      }

      await this.prisma.$transaction([
        this.prisma.tradeOrder.update({
          where: { id: tradeOrder.id },
          data: { protectedAt: new Date() },
        }),
        this.prisma.signalMessage.update({
          where: { id: signalMessageId },
          data: { status: 'PROTECTED' },
        }),
        this.prisma.tradeEvent.create({
          data: {
            signalMessageId,
            tradeOrderId: tradeOrder.id,
            type: 'PROTECTION_VERIFIED',
            message: 'Stop loss and take profit verified',
            payload: this.json(protection.raw),
          },
        }),
      ]);

      await this.notify(
        signalMessageId,
        tradeOrder.id,
        `✅ Protected ${signal.side} ${signal.symbol}\nQuantity: ${fill.executedQuantity}\nFill: ${fill.averagePrice}\nSL: ${signal.stopLoss}\nTP: ${decision.takeProfit}`,
      );
      return {
        tradeOrderId: tradeOrder.id,
        exchangeOrderId: placed.orderId,
        decision,
      };
    } catch (error) {
      const message = this.errorMessage(error);
      await this.prisma.$transaction([
        this.prisma.tradeOrder.update({
          where: { id: tradeOrder.id },
          data: { status: 'FAILED', errorMessage: message },
        }),
        this.prisma.signalMessage.update({
          where: { id: signalMessageId },
          data: { status: 'ORDER_FAILED', errorMessage: message },
        }),
        this.prisma.tradeEvent.create({
          data: {
            signalMessageId,
            tradeOrderId: tradeOrder.id,
            type: 'TRADE_FAILED',
            message,
          },
        }),
      ]);
      await this.notify(
        signalMessageId,
        tradeOrder.id,
        `❌ Trade failed for ${signal.symbol}: ${message}`,
      );
      throw error;
    }
  }

  private async event(
    signalMessageId: number,
    tradeOrderId: string,
    type: 'LEVERAGE_SET',
    payload: unknown,
  ) {
    await this.prisma.tradeEvent.create({
      data: {
        signalMessageId,
        tradeOrderId,
        type,
        payload: this.json(payload),
      },
    });
  }

  private async notify(
    signalMessageId: number,
    tradeOrderId: string,
    message: string,
  ) {
    try {
      const sent = await this.notifier.notify(message);
      await this.prisma.tradeEvent.create({
        data: {
          signalMessageId,
          tradeOrderId,
          type: 'ADMIN_NOTIFIED',
          message: sent
            ? 'Admin notification sent'
            : 'Admin notification not configured',
        },
      });
    } catch (error) {
      this.logger.error(
        `Admin notification failed: ${this.errorMessage(error)}`,
      );
    }
  }

  private json(value: unknown): any {
    return JSON.parse(JSON.stringify(value));
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
