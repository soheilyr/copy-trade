import { SymbolRules } from '../risk/risk.types';

export interface ToobitCredentials {
  apiKey: string;
  apiSecret: string;
}

export interface ToobitAccountSnapshot {
  equity: number;
  availableBalance: number;
  openTradeCount: number;
  totalExposure: number;
  symbolExposure: number;
}

export interface ToobitOrderRequest {
  symbol: string;
  side: 'BUY_OPEN' | 'SELL_OPEN';
  entryPrice?: number;
  quantity: number;
  orderType: 'Market' | 'Input';
  clientOrderId: string;
  stopLoss: number;
  takeProfit: number;
}

export interface ToobitOrderResult {
  orderId: string;
  clientOrderId: string;
  status: string;
  raw: Record<string, unknown>;
}

export interface ToobitFillResult {
  status: string;
  averagePrice: number;
  executedQuantity: number;
  raw: Record<string, unknown>;
}

export interface ToobitProtectionResult {
  stopLossPresent: boolean;
  takeProfitPresent: boolean;
  raw: unknown;
}

export interface ToobitMarketSnapshot {
  price: number;
  rules: SymbolRules;
}


export interface ToobitOrderLookupResult {
  orderId: string;
  clientOrderId: string;
  symbol: string;
  status: string;
  averagePrice: number;
  executedQuantity: number;
  raw: Record<string, unknown>;
}