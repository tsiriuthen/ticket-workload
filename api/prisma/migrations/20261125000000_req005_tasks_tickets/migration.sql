-- REQ-005 Tasks and Tickets (module tasks). Additive: new enums and tables only.

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('WAITING_ESTIMATE', 'REJECTED', 'WAITING_REQUESTER', 'HOLD', 'WAITING_HEAD', 'SENT_BACK', 'IN_PROGRESS', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskParticipantRole" AS ENUM ('REQUESTER', 'ASSIGNEE', 'FORMER_ASSIGNEE', 'HEAD');

-- CreateEnum
CREATE TYPE "TaskHistoryAction" AS ENUM ('CREATED', 'EDITED', 'ESTIMATED', 'REJECTED', 'TIME_APPROVED', 'TIME_DECLINED', 'HEAD_APPROVED', 'HEAD_SKIPPED', 'HEAD_DECLINED', 'RESENT', 'REASSIGNED', 'CANCELLED', 'CANCELLED_BY_PROJECT_CLOSE');

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "requesterUserId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "priority" "TaskPriority" NOT NULL DEFAULT 'NORMAL',
    "dueAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskRevision" (
    "taskId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "priority" "TaskPriority" NOT NULL,
    "dueAt" TIMESTAMPTZ(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskRevision_pkey" PRIMARY KEY ("taskId","revision")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "assigneeUserId" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'WAITING_ESTIMATE',
    "estimateMinutes" INTEGER,
    "estimatedRevision" INTEGER,
    "everEstimated" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskParticipant" (
    "taskId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "TaskParticipantRole" NOT NULL,

    CONSTRAINT "TaskParticipant_pkey" PRIMARY KEY ("taskId","userId","role")
);

-- CreateTable
CREATE TABLE "TaskHistory" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "ticketId" TEXT,
    "organizationId" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorUserId" TEXT,
    "action" "TaskHistoryAction" NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "TaskHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Task_organizationId_projectId_idx" ON "Task"("organizationId", "projectId");

-- CreateIndex
CREATE INDEX "Ticket_organizationId_assigneeUserId_status_idx" ON "Ticket"("organizationId", "assigneeUserId", "status");

-- CreateIndex
CREATE INDEX "Ticket_organizationId_status_idx" ON "Ticket"("organizationId", "status");

-- CreateIndex
CREATE INDEX "Ticket_taskId_idx" ON "Ticket"("taskId");

-- CreateIndex
CREATE INDEX "TaskParticipant_organizationId_userId_idx" ON "TaskParticipant"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "TaskHistory_taskId_at_idx" ON "TaskHistory"("taskId", "at");

-- AddForeignKey
ALTER TABLE "TaskRevision" ADD CONSTRAINT "TaskRevision_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskParticipant" ADD CONSTRAINT "TaskParticipant_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskHistory" ADD CONSTRAINT "TaskHistory_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Rules the schema language cannot state (design.md, Data).
-- ---------------------------------------------------------------------------
-- One live Ticket per person per Task (REQ-005 BR-7); a cancelled one frees the person again.
CREATE UNIQUE INDEX "Ticket_taskId_assigneeUserId_live_key" ON "Ticket"("taskId", "assigneeUserId") WHERE "status" <> 'CANCELLED';
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_estimateMinutes_positive" CHECK ("estimateMinutes" IS NULL OR "estimateMinutes" > 0);
ALTER TABLE "Task" ADD CONSTRAINT "Task_revision_positive" CHECK ("revision" >= 1);

-- ---------------------------------------------------------------------------
-- Row-level security (REQ-005 AC-20): chosen organisation only.
-- ---------------------------------------------------------------------------
ALTER TABLE "Task" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Task" FORCE ROW LEVEL SECURITY;
CREATE POLICY task_current_org ON "Task"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

ALTER TABLE "TaskRevision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TaskRevision" FORCE ROW LEVEL SECURITY;
CREATE POLICY task_revision_current_org ON "TaskRevision"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

ALTER TABLE "Ticket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Ticket" FORCE ROW LEVEL SECURITY;
CREATE POLICY ticket_current_org ON "Ticket"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

ALTER TABLE "TaskParticipant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TaskParticipant" FORCE ROW LEVEL SECURITY;
CREATE POLICY task_participant_current_org ON "TaskParticipant"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

ALTER TABLE "TaskHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TaskHistory" FORCE ROW LEVEL SECURITY;
CREATE POLICY task_history_current_org ON "TaskHistory"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));
