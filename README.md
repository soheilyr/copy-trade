# Copy Trade Telegram Service

NestJS service that monitors Telegram signal channels, parses normalized futures
signals, applies account-level risk controls, and submits protected Toobit
USDT-M futures orders.

## Safety Flow

1. GramJS receives a new channel message.
2. The message is deduplicated and persisted before parsing.
3. The parser requires symbol, side, stop loss, and at least one take profit.
4. Live Toobit market, account, position, and exchange-rule data are fetched.
5. Quantity is calculated from equity risk and stop distance, then rounded down
   to the exchange quantity step.
6. Open-trade, margin, total-exposure, symbol-exposure, entry-deviation, and
   reward/risk limits are checked.
7. Leverage is set and a market entry is submitted with attached market TP/SL.
8. Fill is confirmed from the Toobit user WebSocket; REST query reconciles a
   missed or timed-out event.
9. TP/SL are verified after fill. If either is absent, the position is
   immediately market-closed with `reduceOnly`.
10. Every lifecycle transition is stored in `TradeEvent`, and the admin is
    notified through a Telegram bot.

## Setup

```bash
cp .env.example .env
npm install
docker compose up -d
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

Swagger is available at `http://localhost:3000/docs`.

## Required Database Configuration

Create an active `ExchangeAccount` with Toobit futures API credentials, enable
`BotSetting.tradeEnabled`, and set `SignalChannel.autoTradeEnabled` only after
validating the account on a low-risk environment. API keys must have futures
trading permission and must not have withdrawal permission.

Important `BotSetting` controls:

- `riskPercent`: maximum equity loss at the stop for one trade.
- `maxOpenTrades`: maximum number of simultaneous exchange positions.
- `maxTotalExposurePercent`: maximum total notional relative to equity.
- `maxSymbolExposurePercent`: maximum notional for one symbol.
- `maxEntryDeviationPercent`: rejects stale limit/zone signals.
- `minRewardRiskRatio`: minimum first-target reward/risk.
- `fillTimeoutSeconds`: WebSocket fill wait before REST reconciliation.

New channels are registered when
`POST /telegram/accounts/:id/channels/:channelId/listen/start` is called.
Auto-trading defaults to disabled.

## Signal Format

```text
#Signal
Pair: BTC/USDT
Position: BUY
Entry: 60000
SL: 59000
TP1: 62000
TP2: 63000
Leverage: 5x
```

`LONG`, `SHORT`, `BUY`, `SELL`, entry ranges, and market entries are supported.

## Validation

```bash
npm run build
npm test -- --runInBand
```

Do not enable live trading until Toobit test orders confirm the account's
position mode and attached TP/SL behavior.

• Implemented

  - Added durable Telegram ingestion, deduplication, parsing, and lifecycle persistence in src/signals/signals.service.ts:23.
  - Added strict position sizing and exposure controls in src/risk/risk-engine.service.ts:7.
  - Added protected Toobit futures execution, WebSocket fill confirmation, REST reconciliation, TP/SL verification, and emergency close in src/toobit/toobit.service.ts:156. The request formats follow Toobit’s
    current USDT-M documentation.

  - Added full trade orchestration and admin notifications in src/trading/trade-execution.service.ts:9.
  - Added lifecycle event storage and risk settings in prisma/schema.prisma:251 with migration prisma/migrations/20260809000000_add_protected_trade_flow/migration.sql:1.
  - Added setup and safety documentation in README.md:7 and .env.example:1.

  Validation

  - npm run build passes.
  - All 7 Jest tests pass.
  - Prisma schema validates.
  - ESLint passes with 12 existing/non-blocking any warnings.

  Live migrations and real Toobit orders were not executed; validate with minimal-risk credentials before enabling autoTradeEnabled.
