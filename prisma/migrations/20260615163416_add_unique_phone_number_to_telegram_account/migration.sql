/*
  Warnings:

  - A unique constraint covering the columns `[phoneNumber]` on the table `TelegramAccount` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "TelegramAccount_phoneNumber_key" ON "TelegramAccount"("phoneNumber");
