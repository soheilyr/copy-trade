import { Injectable } from '@nestjs/common';
import { RiskContext, RiskDecision } from './risk.types';

export class RiskRejectedError extends Error {}

@Injectable()
export class RiskEngineService {
  private calculateLeverage(params: {
    preferredLeverage: number;
    notionalValue: number;
    availableBalance: number;
    stopDistance: number;
    entryPrice: number;
    exchangeMaxLeverage?: number;
  }): number {
    const MAINTENANCE_MARGIN_RATE = 0.005; // use your exchange's value for the symbol
    const LIQUIDATION_BUFFER = 0.005; // room for fees, slippage, mark price gaps
    const USABLE_BALANCE_RATIO = 0.95; // keep some balance free for fees

    this.assertPositive(params.availableBalance, 'Available balance');
    this.assertPositive(params.preferredLeverage, 'Leverage');

    const stopRatio = params.stopDistance / params.entryPrice;

    // Highest leverage that keeps liquidation beyond the stop loss
    const maxSafeLeverage = Math.min(
      Math.floor(
        1 / (stopRatio + MAINTENANCE_MARGIN_RATE + LIQUIDATION_BUFFER),
      ),
      params.exchangeMaxLeverage ?? Number.POSITIVE_INFINITY,
    );

    // Lowest leverage that lets the margin fit in the balance
    const minRequiredLeverage = Math.max(
      1,
      Math.ceil(
        params.notionalValue / (params.availableBalance * USABLE_BALANCE_RATIO),
      ),
    );

    if (minRequiredLeverage > maxSafeLeverage) {
      throw new RiskRejectedError(
        'No leverage fits the available margin while keeping liquidation beyond the stop loss',
      );
    }

    // Use the preferred value, moved into the safe range if needed
    return Math.min(
      Math.max(Math.floor(params.preferredLeverage), minRequiredLeverage),
      maxSafeLeverage,
    );
  }
  evaluate(context: RiskContext): RiskDecision {
    const { signal, settings, symbolRules } = context;
    console.log('here in risk engine');
    console.log('context', context);

    this.assertPositive(context.equity, 'Account equity');
    this.assertPositive(context.availableBalance, 'Available balance');
    this.assertPositive(context.marketPrice, 'Market price');

    if (context.openTradeCount >= settings.maxOpenTrades) {
      throw new RiskRejectedError('Maximum open trades reached');
    }

    const entryPrice = signal.entryPrice ?? context.marketPrice;
    const deviationPercent =
      (Math.abs(entryPrice - context.marketPrice) / context.marketPrice) * 100;
    if (deviationPercent > settings.maxEntryDeviationPercent) {
      throw new RiskRejectedError('Signal entry is too far from market price');
    }

    const stopDistance = Math.abs(entryPrice - signal.stopLoss);
    this.assertPositive(stopDistance, 'Stop distance');

    const takeProfit = signal.takeProfits[0];
    const rewardRiskRatio = Math.abs(takeProfit - entryPrice) / stopDistance;
    if (rewardRiskRatio < settings.minRewardRiskRatio) {
      throw new RiskRejectedError(
        'Reward-to-risk ratio is below the configured minimum',
      );
    }

    const riskAmount = settings.useFixedQuantity
      ? this.fixedRiskAmount(
          settings.fixedQuantityUsdt,
          stopDistance,
          entryPrice,
        )
      : context.equity * (settings.riskPercent / 100);
    const baseQuantity = riskAmount / stopDistance;
    const contractQuantity = baseQuantity / symbolRules.contractMultiplier;
    const quantity = this.floorToStep(
      contractQuantity,
      symbolRules.quantityStep,
    );
    const notionalValue =
      quantity * symbolRules.contractMultiplier * entryPrice;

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
    // if (notionalValue / settings.defaultLeverage > context.availableBalance) {
    //   throw new RiskRejectedError('Insufficient available margin');
    // }

    const totalExposureLimit =
      context.equity * (settings.maxTotalExposurePercent / 100);
    const symbolExposureLimit =
      context.equity * (settings.maxSymbolExposurePercent / 100);
    if (context.totalExposure + notionalValue > totalExposureLimit) {
      throw new RiskRejectedError('Maximum total exposure would be exceeded');
    }
    if (context.symbolExposure + notionalValue > symbolExposureLimit) {
      throw new RiskRejectedError('Maximum symbol exposure would be exceeded');
    }

    const leverage = this.calculateLeverage({
      preferredLeverage: signal.leverage ?? settings.defaultLeverage,
      notionalValue,
      availableBalance: context.availableBalance,
      stopDistance,
      entryPrice,
      exchangeMaxLeverage: 50, // add this field to your symbol rules
    });

    return {
      quantity,
      entryPrice,
      takeProfit,
      leverage,
      riskAmount,
      notionalValue,
      rewardRiskRatio,
    };
  }

  private fixedRiskAmount(
    fixedQuantityUsdt: number | undefined,
    stopDistance: number,
    entryPrice: number,
  ): number {
    this.assertPositive(fixedQuantityUsdt ?? 0, 'Fixed quantity USDT');
    return (fixedQuantityUsdt as number) * (stopDistance / entryPrice);
  }

  private floorToStep(value: number, step: number): number {
    this.assertPositive(step, 'Quantity step');
    const precision = Math.max(0, (step.toString().split('.')[1] ?? '').length);
    return Number(
      (Math.floor((value + Number.EPSILON) / step) * step).toFixed(precision),
    );
  }

  private assertPositive(value: number, name: string): void {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RiskRejectedError(`${name} must be positive`);
    }
  }
}
