-- REQ-003: teams, team heads, who reports to whom and working hours per day (change req-003-org-chart).
-- Expand step only (CLAUDE.md rule 8): a new table and new nullable or defaulted columns. Nothing is dropped.

-- AlterTable
ALTER TABLE "Invitation" ADD COLUMN     "teamId" TEXT;

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN     "hoursPerDay" INTEGER NOT NULL DEFAULT 8,
ADD COLUMN     "reportsToUserId" TEXT,
ADD COLUMN     "teamId" TEXT;

-- CreateTable
CREATE TABLE "Team" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "headUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Team_organizationId_parentId_idx" ON "Team"("organizationId", "parentId");

-- CreateIndex
CREATE UNIQUE INDEX "Team_organizationId_headUserId_key" ON "Team"("organizationId", "headUserId");

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;



-- REQ-003 BR-15: hours per day are an integer from 1 to 24 (default 8 above).
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_hoursPerDay_range" CHECK ("hoursPerDay" BETWEEN 1 AND 24);

-- ---------------------------------------------------------------------------
-- Row-level security for Team (REQ-003 BR-17, AC-15): chosen organisation only.
-- ---------------------------------------------------------------------------
ALTER TABLE "Team" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Team" FORCE ROW LEVEL SECURITY;
CREATE POLICY team_current_org ON "Team"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));
