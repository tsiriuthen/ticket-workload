-- REQ-008 web notifications. Additive: new enums, tables and one nullable column.

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('TICKET_STEP', 'TASK_ALL_DONE', 'TICKET_CANCELLED', 'REMINDER', 'DUE_TODAY', 'DUE_SOON', 'ROLES_CHANGED', 'POSITION_CHANGED', 'INVITED');

-- CreateEnum
CREATE TYPE "DueReminderKind" AS ENUM ('DUE_TODAY', 'DUE_SOON');

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "lastRemindedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "actorUserId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMPTZ(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskDueReminder" (
    "taskId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "DueReminderKind" NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,
    "sentAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskDueReminder_pkey" PRIMARY KEY ("taskId","kind","dueAt")
);

-- CreateIndex
CREATE INDEX "Notification_userId_organizationId_createdAt_idx" ON "Notification"("userId", "organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");


-- ---------------------------------------------------------------------------
-- Row-level security (design T3).
-- Notification: the owner reads, marks and deletes their own rows of the chosen organisation, plus their
-- invitations (organizationId null). Event handlers insert as the system, bound to the event's organisation;
-- an invitation row (null organisation) needs the handler's flag app.notify_account. The 30-day clean-up
-- deletes with the flag app.job = 'notifications-cleanup'.
-- ---------------------------------------------------------------------------
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_owner ON "Notification"
    FOR ALL
    USING ("userId" = current_setting('app.user_id', true)
           AND ("organizationId" = current_setting('app.org_id', true) OR "organizationId" IS NULL))
    WITH CHECK ("userId" = current_setting('app.user_id', true)
           AND ("organizationId" = current_setting('app.org_id', true) OR "organizationId" IS NULL));
CREATE POLICY notification_system_insert ON "Notification"
    FOR INSERT
    WITH CHECK ("organizationId" = current_setting('app.org_id', true)
           OR ("organizationId" IS NULL AND current_setting('app.notify_account', true) = 'on'));
CREATE POLICY notification_cleanup ON "Notification"
    FOR DELETE
    USING (current_setting('app.job', true) = 'notifications-cleanup');

ALTER TABLE "TaskDueReminder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TaskDueReminder" FORCE ROW LEVEL SECURITY;
CREATE POLICY task_due_reminder_current_org ON "TaskDueReminder"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

-- The due-date job (design T5) scans Tasks and Tickets of every organisation, read only, with app.job set.
CREATE POLICY task_due_job_read ON "Task" FOR SELECT USING (current_setting('app.job', true) = 'due-reminders');
CREATE POLICY ticket_due_job_read ON "Ticket" FOR SELECT USING (current_setting('app.job', true) = 'due-reminders');
