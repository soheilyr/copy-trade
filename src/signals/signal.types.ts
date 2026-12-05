export type SignalSide = 'LONG' | 'SHORT';
export type SignalOrderType = 'MARKET' | 'LIMIT';

export interface NormalizedSignal {
  symbol: string;
  side: SignalSide;
  orderType: SignalOrderType;
  entryPrice?: number;
  entryMin?: number;
  entryMax?: number;
  stopLoss: number;
  takeProfits: number[];
  leverage?: number;
  parserVersion: string;
}

export interface TelegramSignalEnvelope {
  channelId: string;
  messageId: number;
  text: string;
  receivedAt?: Date;
}
