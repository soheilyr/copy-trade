ALTER TYPE "SignalStatus" ADD VALUE IF NOT EXISTS 'RECEIVED';
ALTER TYPE "SignalStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TYPE "SignalStatus" ADD VALUE IF NOT EXISTS 'EXECUTING';
ALTER TYPE "SignalStatus" ADD VALUE IF NOT EXISTS 'PROTECTED';

CREATE TYPE "TradeEventType" AS ENUM (
  'SIGNAL_RECEIVED',
  'SIGNAL_PARSED',
  'SIGNAL_REJECTED',
  'RISK_APPROVED',
  'RISK_REJECTED',
  'LEVERAGE_SET',
  'ENTRY_SUBMITTED',
  'ENTRY_FILLED',
  'PROTECTION_VERIFIED',
  'TRADE_FAILED',
  'ADMIN_NOTIFIED'
);

ALTER TABLE "SignalMessage"
  ALTER COLUMN "pair" DROP NOT NULL,
  ALTER COLUMN "position" DROP NOT NULL,
  ALTER COLUMN "entryPrice" TYPE DECIMAL(65,30) USING "entryPrice"::DECIMAL,
  ALTER COLUMN "entryPrice" DROP NOT NULL,
  ALTER COLUMN "stopLoss" TYPE DECIMAL(65,30) USING "stopLoss"::DECIMAL,
  ALTER COLUMN "stopLoss" DROP NOT NULL,
  ALTER COLUMN "takeProfits" TYPE JSONB USING CASE
    WHEN "takeProfits" IS NULL THEN NULL
    ELSE to_jsonb("takeProfits")
  END,
  ALTER COLUMN "status" SET DEFAULT 'RECEIVED',
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX "SignalMessage_signalChannelId_telegramMessageId_key"
  ON "SignalMessage"("signalChannelId", "telegramMessageId");
CREATE INDEX "SignalMessage_status_idx" ON "SignalMessage"("status");

ALTER TABLE "TradeOrder"
  ADD COLUMN "averageFillPrice" DECIMAL(65,30),
  ADD COLUMN "riskAmount" DECIMAL(65,30),
  ADD COLUMN "notionalValue" DECIMAL(65,30),
  ADD COLUMN "protectedAt" TIMESTAMP(3);

ALTER TABLE "BotSetting"
  ADD COLUMN "maxTotalExposurePercent" DECIMAL(65,30) NOT NULL DEFAULT 50,
  ADD COLUMN "maxSymbolExposurePercent" DECIMAL(65,30) NOT NULL DEFAULT 20,
  ADD COLUMN "maxEntryDeviationPercent" DECIMAL(65,30) NOT NULL DEFAULT 1,
  ADD COLUMN "minRewardRiskRatio" DECIMAL(65,30) NOT NULL DEFAULT 1.5,
  ADD COLUMN "fillTimeoutSeconds" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "marginType" TEXT NOT NULL DEFAULT 'ISOLATED';

CREATE TABLE "TradeEvent" (
  "id" TEXT NOT NULL,
  "signalMessageId" INTEGER,
  "tradeOrderId" TEXT,
  "type" "TradeEventType" NOT NULL,
  "message" TEXT,
  "payload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TradeEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TradeEvent_signalMessageId_idx" ON "TradeEvent"("signalMessageId");
CREATE INDEX "TradeEvent_tradeOrderId_idx" ON "TradeEvent"("tradeOrderId");
CREATE INDEX "TradeEvent_type_idx" ON "TradeEvent"("type");
CREATE INDEX "TradeEvent_createdAt_idx" ON "TradeEvent"("createdAt");

ALTER TABLE "TradeEvent"
  ADD CONSTRAINT "TradeEvent_signalMessageId_fkey"
  FOREIGN KEY ("signalMessageId") REFERENCES "SignalMessage"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TradeEvent"
  ADD CONSTRAINT "TradeEvent_tradeOrderId_fkey"
  FOREIGN KEY ("tradeOrderId") REFERENCES "TradeOrder"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
