-- REQ-002: invitations, roles and inactive members (change req-002-members-roles).
-- Expand step only (CLAUDE.md rule 8): new columns, enum values and a new table. Nothing is dropped or renamed.
-- The deprecated Membership.role stays and is kept in step by the new code, so the previous release keeps
-- working during a slot swap. A later change drops it.

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'REPLACED');

-- AlterEnum
ALTER TYPE "OrgRole" ADD VALUE 'MEMBER';

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN     "isAdmin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isExecutive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" "MemberStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "statusChangedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "withAdmin" BOOLEAN NOT NULL DEFAULT false,
    "withExecutive" BOOLEAN NOT NULL DEFAULT false,
    "invitedBy" TEXT NOT NULL,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "answeredAt" TIMESTAMPTZ(3),

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Invitation_email_status_idx" ON "Invitation"("email", "status");

-- CreateIndex
CREATE INDEX "Invitation_organizationId_status_idx" ON "Invitation"("organizationId", "status");

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Backfill: REQ-001 admins keep their rights under the new columns.
UPDATE "Membership" SET "isAdmin" = true WHERE "role" = 'ORG_ADMIN';

-- REQ-002 BR-14: at most one pending invitation per email and organisation.
CREATE UNIQUE INDEX "Invitation_one_pending_per_email" ON "Invitation"("organizationId", "email") WHERE "status" = 'PENDING';

-- ---------------------------------------------------------------------------
-- Row-level security for Invitation (REQ-002 BR-21, AC-19).
-- The organisation side sees and manages its own invitations (app.org_id).
-- The invitee sees and answers only the invitations sent to their own email (app.user_email),
-- which they need before they belong to the organisation.
-- ---------------------------------------------------------------------------
ALTER TABLE "Invitation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Invitation" FORCE ROW LEVEL SECURITY;
CREATE POLICY invitation_current_org ON "Invitation"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));
CREATE POLICY invitation_own_email_read ON "Invitation" FOR SELECT
    USING ("email" = current_setting('app.user_email', true));
CREATE POLICY invitation_own_email_answer ON "Invitation" FOR UPDATE
    USING ("email" = current_setting('app.user_email', true))
    WITH CHECK ("email" = current_setting('app.user_email', true));
