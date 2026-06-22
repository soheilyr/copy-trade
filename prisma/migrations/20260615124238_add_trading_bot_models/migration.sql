-- CreateEnum
CREATE TYPE "TelegramAccountStatus" AS ENUM ('PENDING', 'CONNECTED', 'DISCONNECTED', 'ERROR');

-- CreateEnum
CREATE TYPE "SignalMessageStatus" AS ENUM ('RECEIVED', 'PARSED', 'PARSE_FAILED', 'IGNORED', 'EXECUTED', 'EXECUTION_FAILED');

-- CreateEnum
CREATE TYPE "TradeSide" AS ENUM ('LONG', 'SHORT');

-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('MARKET', 'LIMIT');

-- CreateEnum
CREATE TYPE "TradeOrderStatus" AS ENUM ('PENDING', 'PLACED', 'PARTIALLY_FILLED', 'FILLED', 'CANCELLED', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "ExchangeType" AS ENUM ('TOOBIT');

-- CreateTable
CREATE TABLE "TelegramAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "sessionString" TEXT,
    "status" "TelegramAccountStatus" NOT NULL DEFAULT 'PENDING',
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalChannel" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "telegramAccountId" TEXT NOT NULL,
    "telegramChannelId" TEXT,
    "username" TEXT,
    "title" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "autoTradeEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignalChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalMessage" (
    "id" TEXT NOT NULL,
    "signalChannelId" TEXT NOT NULL,
    "telegramMessageId" TEXT NOT NULL,
    "rawText" TEXT NOT NULL,
    "status" "SignalMessageStatus" NOT NULL DEFAULT 'RECEIVED',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignalMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParsedSignal" (
    "id" TEXT NOT NULL,
    "signalMessageId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" "TradeSide" NOT NULL,
    "orderType" "OrderType" NOT NULL DEFAULT 'LIMIT',
    "entryPrice" DECIMAL(65,30),
    "entryMin" DECIMAL(65,30),
    "entryMax" DECIMAL(65,30),
    "stopLoss" DECIMAL(65,30),
    "takeProfits" JSONB,
    "leverage" INTEGER,
    "confidence" DOUBLE PRECISION,
    "parserVersion" TEXT,
    "rawParsedData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParsedSignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "exchange" "ExchangeType" NOT NULL DEFAULT 'TOOBIT',
    "label" TEXT,
    "apiKey" TEXT NOT NULL,
    "apiSecret" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExchangeAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeOrder" (
    "id" TEXT NOT NULL,
    "signalMessageId" TEXT,
    "parsedSignalId" TEXT,
    "exchangeAccountId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" "TradeSide" NOT NULL,
    "orderType" "OrderType" NOT NULL,
    "quantity" DECIMAL(65,30),
    "price" DECIMAL(65,30),
    "stopLoss" DECIMAL(65,30),
    "takeProfit" DECIMAL(65,30),
    "leverage" INTEGER,
    "clientOrderId" TEXT,
    "exchangeOrderId" TEXT,
    "status" "TradeOrderStatus" NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "placedAt" TIMESTAMP(3),
    "filledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradeOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotSetting" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tradeEnabled" BOOLEAN NOT NULL DEFAULT false,
    "defaultLeverage" INTEGER NOT NULL DEFAULT 5,
    "riskPercent" DECIMAL(65,30) NOT NULL DEFAULT 1.0,
    "maxOpenTrades" INTEGER NOT NULL DEFAULT 3,
    "useFixedQuantity" BOOLEAN NOT NULL DEFAULT false,
    "fixedQuantityUsdt" DECIMAL(65,30),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TelegramAccount_userId_idx" ON "TelegramAccount"("userId");

-- CreateIndex
CREATE INDEX "SignalChannel_userId_idx" ON "SignalChannel"("userId");

-- CreateIndex
CREATE INDEX "SignalChannel_telegramAccountId_idx" ON "SignalChannel"("telegramAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "SignalChannel_telegramAccountId_telegramChannelId_key" ON "SignalChannel"("telegramAccountId", "telegramChannelId");

-- CreateIndex
CREATE INDEX "SignalMessage_signalChannelId_idx" ON "SignalMessage"("signalChannelId");

-- CreateIndex
CREATE UNIQUE INDEX "SignalMessage_signalChannelId_telegramMessageId_key" ON "SignalMessage"("signalChannelId", "telegramMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "ParsedSignal_signalMessageId_key" ON "ParsedSignal"("signalMessageId");

-- CreateIndex
CREATE INDEX "ParsedSignal_symbol_idx" ON "ParsedSignal"("symbol");

-- CreateIndex
CREATE INDEX "ParsedSignal_side_idx" ON "ParsedSignal"("side");

-- CreateIndex
CREATE INDEX "ExchangeAccount_userId_idx" ON "ExchangeAccount"("userId");

-- CreateIndex
CREATE INDEX "TradeOrder_symbol_idx" ON "TradeOrder"("symbol");

-- CreateIndex
CREATE INDEX "TradeOrder_status_idx" ON "TradeOrder"("status");

-- CreateIndex
CREATE INDEX "TradeOrder_exchangeAccountId_idx" ON "TradeOrder"("exchangeAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "TradeOrder_clientOrderId_key" ON "TradeOrder"("clientOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "BotSetting_userId_key" ON "BotSetting"("userId");

-- AddForeignKey
ALTER TABLE "TelegramAccount" ADD CONSTRAINT "TelegramAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalChannel" ADD CONSTRAINT "SignalChannel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalChannel" ADD CONSTRAINT "SignalChannel_telegramAccountId_fkey" FOREIGN KEY ("telegramAccountId") REFERENCES "TelegramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalMessage" ADD CONSTRAINT "SignalMessage_signalChannelId_fkey" FOREIGN KEY ("signalChannelId") REFERENCES "SignalChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParsedSignal" ADD CONSTRAINT "ParsedSignal_signalMessageId_fkey" FOREIGN KEY ("signalMessageId") REFERENCES "SignalMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeAccount" ADD CONSTRAINT "ExchangeAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_signalMessageId_fkey" FOREIGN KEY ("signalMessageId") REFERENCES "SignalMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_parsedSignalId_fkey" FOREIGN KEY ("parsedSignalId") REFERENCES "ParsedSignal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_exchangeAccountId_fkey" FOREIGN KEY ("exchangeAccountId") REFERENCES "ExchangeAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BotSetting" ADD CONSTRAINT "BotSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
