import { Injectable } from '@nestjs/common';
import { NormalizedSignal } from './signal.types';

export class SignalParseError extends Error {}

@Injectable()
export class SignalParserService {
  readonly version = 'regex-v2';

  isPotentialSignal(text: string): boolean {
    if (!text?.trim()) return false;

    return (
      /(?:#\s*signal|\bsignal\b)/i.test(text) &&
      /(?:pair|symbol)\s*:/i.test(text) &&
      /(?:position|side)\s*:/i.test(text) &&
      /(?:\bsl\b|stop\s*loss)\s*:/i.test(text)
    );
  }

  parse(text: string): NormalizedSignal {
    if (!this.isPotentialSignal(text)) {
      throw new SignalParseError('Message does not match the signal format');
    }

    const symbolText = this.capture(
      text,
      /(?:pair|symbol)\s*:\s*([A-Z0-9/_-]+)/i,
    );
    const sideText = this.capture(
      text,
      /(?:position|side)\s*:\s*(BUY|SELL|LONG|SHORT)/i,
    );
    const stopLoss = this.number(
      this.capture(text, /(?:\bsl\b|stop\s*loss)\s*:\s*\$?\s*([\d.,]+)/i),
      'stop loss',
    );
    const leverageMatch = text.match(/(?:leverage|lev)\s*:\s*(\d{1,3})\s*x?/i);
    const entryRange = text.match(
      /(?:entry(?:\s*(?:zone|price|market))?)\s*:\s*\$?\s*([\d.,]+)\s*(?:-|–|to)\s*\$?\s*([\d.,]+)/i,
    );
    const singleEntry = text.match(
      /(?:entry(?:\s*(?:price|market))?)\s*:\s*(?:market|\$?\s*([\d.,]+))/i,
    );
    const takeProfits = [
      ...text.matchAll(
        /(?:\btp\s*\d*|take\s*profit\s*\d*)\s*:\s*\$?\s*([\d.,]+)/gi,
      ),
    ]
      .map((match) => this.number(match[1], 'take profit'))
      .filter((value, index, values) => values.indexOf(value) === index);

    if (takeProfits.length === 0) {
      throw new SignalParseError('At least one take profit is required');
    }

    const side = /BUY|LONG/i.test(sideText) ? 'LONG' : 'SHORT';
    const normalizedSymbol = this.normalizeSymbol(symbolText);
    const signal: NormalizedSignal = {
      symbol: normalizedSymbol,
      side,
      orderType: singleEntry?.[1] ? 'LIMIT' : 'MARKET',
      stopLoss,
      takeProfits,
      leverage: leverageMatch ? Number(leverageMatch[1]) : undefined,
      parserVersion: this.version,
    };

    if (entryRange) {
      signal.entryMin = this.number(entryRange[1], 'entry minimum');
      signal.entryMax = this.number(entryRange[2], 'entry maximum');
      if (signal.entryMin > signal.entryMax) {
        [signal.entryMin, signal.entryMax] = [signal.entryMax, signal.entryMin];
      }
      signal.entryPrice = (signal.entryMin + signal.entryMax) / 2;
      signal.orderType = 'LIMIT';
    } else if (singleEntry?.[1]) {
      signal.entryPrice = this.number(singleEntry[1], 'entry price');
    }

    this.validateDirection(signal);
    return signal;
  }

  private capture(text: string, pattern: RegExp): string {
    const value = text.match(pattern)?.[1];
    if (!value)
      throw new SignalParseError(`Missing required field: ${pattern.source}`);
    return value;
  }

  private number(value: string, field: string): number {
    const parsed = Number(value.replace(/,/g, ''));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new SignalParseError(`Invalid ${field}`);
    }
    return parsed;
  }

  private normalizeSymbol(value: string): string {
    const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const base = compact.endsWith('USDT') ? compact.slice(0, -4) : compact;
    if (!base || !/^[A-Z0-9]{2,15}$/.test(base)) {
      throw new SignalParseError('Invalid trading symbol');
    }
    return `${base}-SWAP-USDT`;
  }

  private validateDirection(signal: NormalizedSignal): void {
    const entry = signal.entryPrice;
    if (!entry) return;

    if (signal.side === 'LONG') {
      if (signal.stopLoss >= entry) {
        throw new SignalParseError('Long stop loss must be below entry');
      }
      if (signal.takeProfits.some((target) => target <= entry)) {
        throw new SignalParseError('Long take profits must be above entry');
      }
    } else {
      if (signal.stopLoss <= entry) {
        throw new SignalParseError('Short stop loss must be above entry');
      }
      if (signal.takeProfits.some((target) => target >= entry)) {
        throw new SignalParseError('Short take profits must be below entry');
      }
    }
  }
}
