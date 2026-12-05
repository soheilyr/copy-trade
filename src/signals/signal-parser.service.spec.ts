import { SignalParseError, SignalParserService } from './signal-parser.service';

describe('SignalParserService', () => {
  const parser = new SignalParserService();

  it('normalizes a long limit signal', () => {
    expect(
      parser.parse(`
        #Signal
        Pair: BTC/USDT
        Position: BUY
        Entry: 60000
        SL: 59000
        TP1: 62000
        TP2: 63000
        Leverage: 5x
      `),
    ).toEqual({
      symbol: 'BTC-SWAP-USDT',
      side: 'LONG',
      orderType: 'LIMIT',
      entryPrice: 60000,
      stopLoss: 59000,
      takeProfits: [62000, 63000],
      leverage: 5,
      parserVersion: 'regex-v2',
    });
  });

  it('normalizes an entry range', () => {
    const signal = parser.parse(`
      SIGNAL
      Symbol: ETHUSDT
      Side: SHORT
      Entry Zone: 3100 - 3200
      Stop Loss: 3250
      Take Profit 1: 3000
    `);

    expect(signal.entryMin).toBe(3100);
    expect(signal.entryMax).toBe(3200);
    expect(signal.entryPrice).toBe(3150);
    expect(signal.side).toBe('SHORT');
  });

  it('rejects protection on the wrong side of entry', () => {
    expect(() =>
      parser.parse(`
        #signal
        Pair: BTCUSDT
        Position: LONG
        Entry: 60000
        SL: 61000
        TP1: 62000
      `),
    ).toThrow(SignalParseError);
  });
});
