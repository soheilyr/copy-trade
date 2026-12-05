/*
  Warnings:

  - The primary key for the `SignalMessage` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `rawText` on the `SignalMessage` table. All the data in the column will be lost.
  - You are about to drop the column `receivedAt` on the `SignalMessage` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `SignalMessage` table. All the data in the column will be lost.
  - The `id` column on the `SignalMessage` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `status` column on the `SignalMessage` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `signalMessageId` column on the `TradeOrder` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `signalMessageId` on the `ParsedSignal` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Added the required column `entryPrice` to the `SignalMessage` table without a default value. This is not possible if the table is not empty.
  - Added the required column `pair` to the `SignalMessage` table without a default value. This is not possible if the table is not empty.
  - Added the required column `position` to the `SignalMessage` table without a default value. This is not possible if the table is not empty.
  - Added the required column `rawMessage` to the `SignalMessage` table without a default value. This is not possible if the table is not empty.
  - Added the required column `stopLoss` to the `SignalMessage` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `telegramMessageId` on the `SignalMessage` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "SignalStatus" AS ENUM ('PARSED', 'ORDER_PLACED', 'ORDER_FAILED', 'CLOSED');

-- DropForeignKey
ALTER TABLE "ParsedSignal" DROP CONSTRAINT "ParsedSignal_signalMessageId_fkey";

-- DropForeignKey
ALTER TABLE "SignalMessage" DROP CONSTRAINT "SignalMessage_signalChannelId_fkey";

-- DropForeignKey
ALTER TABLE "TradeOrder" DROP CONSTRAINT "TradeOrder_signalMessageId_fkey";

-- DropIndex
DROP INDEX "SignalMessage_signalChannelId_idx";

-- DropIndex
DROP INDEX "SignalMessage_signalChannelId_telegramMessageId_key";

-- AlterTable
ALTER TABLE "ParsedSignal" DROP COLUMN "signalMessageId",
ADD COLUMN     "signalMessageId" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "SignalMessage" DROP CONSTRAINT "SignalMessage_pkey",
DROP COLUMN "rawText",
DROP COLUMN "receivedAt",
DROP COLUMN "updatedAt",
ADD COLUMN     "entryPrice" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "errorMessage" TEXT,
ADD COLUMN     "orderId" TEXT,
ADD COLUMN     "pair" TEXT NOT NULL,
ADD COLUMN     "position" TEXT NOT NULL,
ADD COLUMN     "rawMessage" TEXT NOT NULL,
ADD COLUMN     "stopLoss" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "takeProfits" DOUBLE PRECISION,
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ALTER COLUMN "signalChannelId" DROP NOT NULL,
DROP COLUMN "telegramMessageId",
ADD COLUMN     "telegramMessageId" INTEGER NOT NULL,
DROP COLUMN "status",
ADD COLUMN     "status" "SignalStatus" NOT NULL DEFAULT 'PARSED',
ADD CONSTRAINT "SignalMessage_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "TradeOrder" DROP COLUMN "signalMessageId",
ADD COLUMN     "signalMessageId" INTEGER;

-- DropEnum
DROP TYPE "SignalMessageStatus";

-- CreateIndex
CREATE UNIQUE INDEX "ParsedSignal_signalMessageId_key" ON "ParsedSignal"("signalMessageId");

-- AddForeignKey
ALTER TABLE "SignalMessage" ADD CONSTRAINT "SignalMessage_signalChannelId_fkey" FOREIGN KEY ("signalChannelId") REFERENCES "SignalChannel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParsedSignal" ADD CONSTRAINT "ParsedSignal_signalMessageId_fkey" FOREIGN KEY ("signalMessageId") REFERENCES "SignalMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_signalMessageId_fkey" FOREIGN KEY ("signalMessageId") REFERENCES "SignalMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
