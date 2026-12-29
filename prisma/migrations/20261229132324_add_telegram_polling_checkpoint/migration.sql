-- AlterEnum
ALTER TYPE "SignalStatus" ADD VALUE 'RECONCILIATION_REQUIRED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TradeOrderStatus" ADD VALUE 'SUBMITTING';
ALTER TYPE "TradeOrderStatus" ADD VALUE 'SUBMISSION_UNKNOWN';

-- AlterTable
ALTER TABLE "SignalChannel" ADD COLUMN     "lastPolledMessageId" INTEGER;

-- AlterTable
ALTER TABLE "TradeOrder" ADD COLUMN     "submissionStartedAt" TIMESTAMP(3);
