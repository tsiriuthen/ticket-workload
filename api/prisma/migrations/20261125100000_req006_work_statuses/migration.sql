-- REQ-006 (with REQ-005 v5), part 1: new enum values and nullable columns only (additive).
-- New enum values cannot be used in the transaction that adds them, so the index and backfill are in part 2.

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TaskHistoryAction" ADD VALUE 'STARTED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'SUBMITTED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'ACCEPTED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'RETURNED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'RESTARTED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'TRANSFER_REQUESTED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'TRANSFER_ACCEPTED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'TRANSFER_DECLINED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'TRANSFER_CANCELLED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'TICKETS_ADDED';
ALTER TYPE "TaskHistoryAction" ADD VALUE 'MARKED_DONE';

-- AlterEnum
ALTER TYPE "TaskParticipantRole" ADD VALUE 'TRANSFER_TARGET';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TicketStatus" ADD VALUE 'WAITING_START';
ALTER TYPE "TicketStatus" ADD VALUE 'SUBMITTED';
ALTER TYPE "TicketStatus" ADD VALUE 'RECHECK';
ALTER TYPE "TicketStatus" ADD VALUE 'DONE';
ALTER TYPE "TicketStatus" ADD VALUE 'WAITING_TRANSFER';

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "markedDoneAt" TIMESTAMPTZ(3),
ADD COLUMN     "markedDoneBy" TEXT;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "doneAt" TIMESTAMPTZ(3),
ADD COLUMN     "note" TEXT,
ADD COLUMN     "solution" TEXT,
ADD COLUMN     "startedAt" TIMESTAMPTZ(3),
ADD COLUMN     "transferFromStatus" "TicketStatus",
ADD COLUMN     "transferToUserId" TEXT;

