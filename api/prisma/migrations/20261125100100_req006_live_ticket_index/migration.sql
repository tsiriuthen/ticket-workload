-- REQ-006 (with REQ-005 v5), part 2.

-- Design T2 (approved): a done Ticket no longer blocks a new Ticket for the same person in the Task (REQ-006 BR-17, BR-19).
-- Replacing the index is the one non-additive step; the new index is looser, so no existing row breaks.
DROP INDEX "Ticket_taskId_assigneeUserId_live_key";
CREATE UNIQUE INDEX "Ticket_taskId_assigneeUserId_live_key" ON "Ticket"("taskId", "assigneeUserId") WHERE "status" NOT IN ('CANCELLED', 'DONE');

-- Design T2: Tickets already in progress (sample data) get their approval time as the start time (REQ-006 BR-3).
-- Ticket is under FORCE RLS; lift it only around the backfill, as REQ-004 did for Organization.
ALTER TABLE "Ticket" NO FORCE ROW LEVEL SECURITY;
UPDATE "Ticket" SET "startedAt" = "updatedAt" WHERE "status" = 'IN_PROGRESS' AND "startedAt" IS NULL;
ALTER TABLE "Ticket" FORCE ROW LEVEL SECURITY;
