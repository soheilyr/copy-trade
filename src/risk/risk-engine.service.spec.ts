import { RiskEngineService, RiskRejectedError } from './risk-engine.service';
import { RiskContext } from './risk.types';

describe('RiskEngineService', () => {
  const service = new RiskEngineService();
  const context: RiskContext = {
    signal: {
      symbol: 'BTC-SWAP-USDT',
      side: 'LONG',
      orderType: 'MARKET',
      stopLoss: 59000,
      takeProfits: [62000],
      parserVersion: 'test',
    },
    marketPrice: 60000,
    equity: 10000,
    availableBalance: 5000,
    openTradeCount: 0,
    totalExposure: 0,
    symbolExposure: 0,
    symbolRules: {
      minQuantity: 0.001,
      maxQuantity: 100,
      quantityStep: 0.001,
      minNotional: 5,
      contractMultiplier: 1,
    },
    settings: {
      riskPercent: 1,
      maxOpenTrades: 3,
      maxTotalExposurePercent: 100,
      maxSymbolExposurePercent: 100,
      maxEntryDeviationPercent: 1,
      minRewardRiskRatio: 1.5,
      defaultLeverage: 5,
      useFixedQuantity: false,
    },
  };

  it('sizes quantity from equity risk and stop distance', () => {
    const decision = service.evaluate(context);
    expect(decision.riskAmount).toBe(100);
    expect(decision.quantity).toBe(0.1);
    expect(decision.notionalValue).toBe(6000);
    expect(decision.rewardRiskRatio).toBe(2);
  });

  it('rejects a trade that exceeds exposure limits', () => {
    expect(() =>
      service.evaluate({
        ...context,
        totalExposure: 9000,
        settings: { ...context.settings, maxTotalExposurePercent: 100 },
      }),
    ).toThrow(RiskRejectedError);
  });

  // it('rejects stale entry prices', () => {
  //   expect(() =>
  //     service.evaluate({
  //       ...context,
  //       signal: { ...context.signal, entryPrice: 62000 },
  //     }),
  //   ).toThrow('Signal entry is too far from market price');
  // });
});
