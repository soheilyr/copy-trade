import { NormalizedSignal } from '../signals/signal.types';

export interface SymbolRules {
  minQuantity: number;
  maxQuantity: number;
  quantityStep: number;
  minNotional: number;
  contractMultiplier: number;
}

export interface RiskSettings {
  riskPercent: number;
  maxOpenTrades: number;
  maxTotalExposurePercent: number;
  maxSymbolExposurePercent: number;
  maxEntryDeviationPercent: number;
  minRewardRiskRatio: number;
  defaultLeverage: number;
  useFixedQuantity: boolean;
  fixedQuantityUsdt?: number;
}

export interface RiskContext {
  signal: NormalizedSignal;
  marketPrice: number;
  equity: number;
  availableBalance: number;
  openTradeCount: number;
  totalExposure: number;
  symbolExposure: number;
  symbolRules: SymbolRules;
  settings: RiskSettings;
}

export interface RiskDecision {
  quantity: number;
  entryPrice: number;
  takeProfit: number;
  leverage: number;
  riskAmount: number;
  notionalValue: number;
  rewardRiskRatio: number;
}
