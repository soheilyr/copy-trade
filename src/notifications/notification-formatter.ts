
export interface TradeExecutedNotification {
  tradeOrderId: string;
  exchangeOrderId: string;
  signalMessageId: number;
  symbol: string;
  side: 'LONG' | 'SHORT';
  orderType: string;
  quantity: number;
  entryPrice: number;
  leverage: number;
  notionalValue: number;
  riskAmount: number;
  stopLoss: number;
  takeProfit: number;
}

export type TradeExitReason =
  | 'TAKE_PROFIT'
  | 'STOP_LOSS'
  | 'MANUAL'
  | 'LIQUIDATION'
  | 'UNKNOWN';

export interface TradeClosedNotification {
  tradeOrderId: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  reason: TradeExitReason;
  entryPrice: number;
  exitPrice: number;
  closedQuantity: number;
  realizedPnl: number;
  leverage: number;
  remainingQuantity?: number;
}

export class NotificationFormatter {
  private static escape(value: unknown): string {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private static money(value: number): string {
    return `$${value.toLocaleString('en-US', {
      maximumFractionDigits: 4,
    })}`;
  }

  private static number(value: number): string {
    return value.toLocaleString('en-US', {
      maximumFractionDigits: 8,
    });
  }

  static tradeExecuted(data: TradeExecutedNotification): string {
    const sideEmoji = data.side === 'LONG' ? '🟢' : '🔴';

    return [
      `🚀 <b>TRADE EXECUTED</b>`,
      `━━━━━━━━━━━━━━━━━━`,
      `${sideEmoji} <b>${this.escape(data.symbol)}</b>`,
      `<b>${data.side}</b> · ${this.escape(data.orderType)} · ${data.leverage}x`,
      ``,
      `📊 <b>POSITION DETAILS</b>`,
      `├ Entry: <code>${this.money(data.entryPrice)}</code>`,
      `├ Quantity: <code>${this.number(data.quantity)}</code>`,
      `├ Notional: <code>${this.money(data.notionalValue)}</code>`,
      `├ Risk: <code>${this.money(data.riskAmount)}</code>`,
      `└ Leverage: <code>${data.leverage}x</code>`,
      ``,
      `🛡 <b>TRADE PROTECTION</b>`,
      `├ Stop Loss: <code>${this.money(data.stopLoss)}</code>`,
      `└ Take Profit: <code>${this.money(data.takeProfit)}</code>`,
      ``,
      `✅ SL verified`,
      `✅ TP verified`,
      ``,
      `📝 <b>SIGNAL INFORMATION</b>`,
      `├ Signal ID: <code>${data.signalMessageId}</code>`,
      `├ Trade ID: <code>${this.escape(data.tradeOrderId)}</code>`,
      `└ Exchange Order: <code>${this.escape(data.exchangeOrderId)}</code>`,
      ``,
      `⚡ <b>STATUS:</b> POSITION OPEN & PROTECTED`,
    ].join('\n');
  }

  static tradeClosed(data: TradeClosedNotification): string {
    const isProfit = data.realizedPnl >= 0;

    const reasonLabels: Record<TradeExitReason, string> = {
      TAKE_PROFIT: '🎯 TAKE PROFIT HIT',
      STOP_LOSS: '🛑 STOP LOSS HIT',
      MANUAL: '✋ MANUALLY CLOSED',
      LIQUIDATION: '⚠️ LIQUIDATED',
      UNKNOWN: '📌 POSITION CLOSED',
    };

    return [
      `${isProfit ? '💰' : '⚠️'} <b>${reasonLabels[data.reason]}</b>`,
      `━━━━━━━━━━━━━━━━━━`,
      `<b>${this.escape(data.symbol)}</b> · ${data.side}`,
      ``,
      `📊 <b>EXIT DETAILS</b>`,
      `├ Entry: <code>${this.money(data.entryPrice)}</code>`,
      `├ Exit: <code>${this.money(data.exitPrice)}</code>`,
      `├ Quantity: <code>${this.number(data.closedQuantity)}</code>`,
      `└ Leverage: <code>${data.leverage}x</code>`,
      ``,
      `${isProfit ? '🟢' : '🔴'} <b>REALIZED PNL</b>`,
      `<code>${isProfit ? '+' : ''}${this.money(data.realizedPnl)}</code>`,
      ``,
      `📦 Remaining: <code>${this.number(data.remainingQuantity ?? 0)}</code>`,
      `🆔 Trade ID: <code>${this.escape(data.tradeOrderId)}</code>`,
      ``,
      `✅ <b>POSITION CLOSED</b>`,
    ].join('\n');
  }
}
