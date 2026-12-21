import { Injectable } from '@nestjs/common';
import { RiskContext, RiskDecision } from './risk.types';

export class RiskRejectedError extends Error {}

const TAKER_FEE_RATE = 0.0005;

// These are approximations. Replace with Toobit's actual
// symbol-specific maintenance margin and liquidation rules.
const MAINTENANCE_MARGIN_RATE = 0.005;
const LIQUIDATION_BUFFER = 0.005;

const USABLE_BALANCE_RATIO = 1;
const EXCHANGE_MAX_LEVERAGE = 50;

@Injectable()
export class RiskEngineService {
  evaluate(context: RiskContext): RiskDecision {
    const { signal, settings, symbolRules } = context;

    // 1. Validate account
    this.assertPositive(context.equity, 'Account equity');
    this.assertPositive(context.availableBalance, 'Available balance');
    this.assertPositive(context.marketPrice, 'Market price');

    this.assertPositive(settings.maxOpenTrades, 'Max open trades');

    if (
      !Number.isInteger(settings.maxOpenTrades) ||
      settings.maxOpenTrades < 1
    ) {
      throw new RiskRejectedError('Invalid max open trades setting');
    }

    if (
      context.openTradeCount < 0 ||
      context.openTradeCount >= settings.maxOpenTrades
    ) {
      throw new RiskRejectedError('Maximum open trades reached');
    }

    // 2. Calculate entry price
    const entryPrice = signal.entryPrice ?? context.marketPrice;

    this.assertPositive(entryPrice, 'Entry price');

    // const deviationPercent =
    //   (Math.abs(entryPrice - context.marketPrice) / context.marketPrice) * 100;

    // if (deviationPercent > settings.maxEntryDeviationPercent) {
    //   throw new RiskRejectedError('Signal entry is too far from market price');
    // }

    // 3. Calculate stop loss distance
    this.assertPositive(signal.stopLoss, 'Stop loss');

    const stopDistance = Math.abs(entryPrice - signal.stopLoss);

    this.assertPositive(stopDistance, 'Stop distance');

    // +1 = Long, -1 = Short
    const direction = signal.stopLoss < entryPrice ? 1 : -1;

    // Validate signal TP direction, if provided.
    this.assertSignalQuality(signal.takeProfits[0], entryPrice, direction);

    // 4. Calculate loss per unit INCLUDING both trading fees
    const lossPerUnit =
      stopDistance + TAKER_FEE_RATE * (entryPrice + signal.stopLoss);

    this.assertPositive(lossPerUnit, 'Loss per unit');

    // 5. Calculate target risk
    // Example: $100 equity * 5% = $5 risk per trade
    const targetRisk = settings.useFixedQuantity
      ? this.fixedRiskAmount(
          settings.fixedQuantityUsdt,
          lossPerUnit,
          entryPrice,
        )
      : context.equity * (settings.riskPercent / 100);

    this.assertPositive(targetRisk, 'Target risk');

    // 6. Calculate position quantity
    // Leverage does NOT determine position risk.

    const quantity = this.floorToStep(
      targetRisk / lossPerUnit / symbolRules.contractMultiplier,
      symbolRules.quantityStep,
    );

    const baseQuantity = quantity * symbolRules.contractMultiplier;

    const notionalValue = baseQuantity * entryPrice;

    if (
      quantity < symbolRules.minQuantity ||
      quantity > symbolRules.maxQuantity
    ) {
      throw new RiskRejectedError(
        'Calculated quantity violates exchange limits',
      );
    }

    if (notionalValue < symbolRules.minNotional) {
      throw new RiskRejectedError(
        'Calculated notional is below exchange minimum',
      );
    }

    // 7. Check total and symbol exposure
    // const totalExposureLimit =
    //   context.equity *
    //   (settings.maxTotalExposurePercent / 100);

    // const symbolExposureLimit =
    //   context.equity *
    //   (settings.maxSymbolExposurePercent / 100);

    // if (
    //   context.totalExposure + notionalValue >
    //   totalExposureLimit
    // ) {
    //   throw new RiskRejectedError(
    //     'Maximum total exposure would be exceeded',
    //   );
    // }

    // if (
    //   context.symbolExposure + notionalValue >
    //   symbolExposureLimit
    // ) {
    //   throw new RiskRejectedError(
    //     'Maximum symbol exposure would be exceeded',
    //   );
    // }

    // 8. Calculate remaining trade slots
    const freeSlots = settings.maxOpenTrades - context.openTradeCount;

    // 9. Calculate leverage based on available margin
    console.log('available balance', context.availableBalance);
    const leverage = this.calculateLeverage({
      notionalValue,
      availableBalance: context.availableBalance,
      freeSlots,
      stopRatio: stopDistance / entryPrice,
    });

    // 10. Calculate TP for NET 1:1.5 reward/risk
    const takeProfitDistance =
      (signal.takeProfits[0] + signal.takeProfits[1]) / 2;
    const takeProfit = takeProfitDistance;

    this.assertPositive(takeProfit, 'Take profit');

    // 11. Calculate actual risk/reward after quantity rounding
    const actualRisk = baseQuantity * lossPerUnit;

    const profitPerUnit =
      direction * (takeProfit - entryPrice) -
      TAKER_FEE_RATE * (entryPrice + takeProfit);

    const actualReward = baseQuantity * profitPerUnit;

    const actualRewardRiskRatio = actualReward / actualRisk;

    // 12. Return decision
    return {
      quantity,
      entryPrice,
      takeProfit,
      leverage,
      riskAmount: actualRisk,
      notionalValue,
      rewardRiskRatio: actualRewardRiskRatio,
    };
  }

  /**
   * Calculates leverage while reserving enough margin
   * for the remaining allowed trade slots.
   */
  private calculateLeverage(params: {
    notionalValue: number;
    availableBalance: number;
    freeSlots: number;
    stopRatio: number;
  }): number {
    const { notionalValue, availableBalance, freeSlots, stopRatio } = params;

    this.assertPositive(notionalValue, 'Notional value');
    this.assertPositive(availableBalance, 'Available balance');
    this.assertPositive(freeSlots, 'Free trade slots');

    const usableBalance = availableBalance * USABLE_BALANCE_RATIO;

    // Maximum leverage allowed by the simplified
    // liquidation safety model.
    const maxSafeLeverage = Math.min(
      Math.floor(
        1 / (stopRatio + MAINTENANCE_MARGIN_RATE + LIQUIDATION_BUFFER),
      ),
      EXCHANGE_MAX_LEVERAGE,
    );

    // Reserve an equal share of available margin
    // for every remaining trade slot.
    const marginPerSlot = usableBalance / freeSlots;

    // Minimum leverage needed to fit this position
    // into its allocated margin.
    const requiredLeverage = Math.max(
      1,
      Math.ceil(notionalValue / marginPerSlot),
    );

    if (requiredLeverage > maxSafeLeverage) {
      throw new RiskRejectedError(
        'Required leverage exceeds the safe leverage limit',
      );
    }
    console.log(requiredLeverage);
    return requiredLeverage;
  }

  /**
   * Validates the direction of the incoming signal TP.
   * The bot calculates its own TP.
   */
  private assertSignalQuality(
    signalTakeProfit: number | undefined,
    entryPrice: number,
    direction: number,
  ): void {
    if (signalTakeProfit === undefined) return;

    const reward = direction * (signalTakeProfit - entryPrice);
    if (reward <= 0) {
      throw new RiskRejectedError(
        'Stop loss and take profit are on the same side of entry',
      );
    }
  }

  private fixedRiskAmount(
    fixedQuantityUsdt: number | undefined,
    lossPerUnit: number,
    entryPrice: number,
  ): number {
    this.assertPositive(fixedQuantityUsdt ?? 0, 'Fixed quantity USDT');

    return fixedQuantityUsdt! * (lossPerUnit / entryPrice);
  }

  private floorToStep(value: number, step: number): number {
    this.assertPositive(step, 'Quantity step');

    const [mantissa, exponent] = step.toExponential().split('e');

    const precision = Math.max(
      0,
      (mantissa.split('.')[1] ?? '').length - Number(exponent),
    );

    return Number((Math.floor(value / step + 1e-9) * step).toFixed(precision));
  }

  private assertPositive(value: number, name: string): void {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RiskRejectedError(`${name} must be positive`);
    }
  }
}
