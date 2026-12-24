/*
  Warnings:

  - You are about to drop the column `userId` on the `SignalChannel` table. All the data in the column will be lost.
  - You are about to drop the column `userId` on the `TelegramAccount` table. All the data in the column will be lost.
  - You are about to drop the `BotSetting` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `User` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "BotSetting" DROP CONSTRAINT "BotSetting_userId_fkey";

-- DropForeignKey
ALTER TABLE "SignalChannel" DROP CONSTRAINT "SignalChannel_userId_fkey";

-- DropForeignKey
ALTER TABLE "TelegramAccount" DROP CONSTRAINT "TelegramAccount_userId_fkey";

-- DropIndex
DROP INDEX "SignalChannel_userId_idx";

-- DropIndex
DROP INDEX "TelegramAccount_userId_idx";

-- AlterTable
ALTER TABLE "SignalChannel" DROP COLUMN "userId";

-- AlterTable
ALTER TABLE "TelegramAccount" DROP COLUMN "userId";

-- DropTable
DROP TABLE "BotSetting";

-- DropTable
DROP TABLE "User";
