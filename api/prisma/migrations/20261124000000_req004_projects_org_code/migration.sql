-- REQ-004 projects, positions, history and code counters; REQ-001 v5 organisation code (change req-004-projects).
-- Expand step apart from the organisation name index (design T4).

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('IN_DEVELOPMENT', 'ACTIVE', 'ON_HOLD', 'CLOSED');

-- CreateEnum
CREATE TYPE "ProjectPositionKind" AS ENUM ('MANAGER', 'SENIOR');

-- CreateEnum
CREATE TYPE "ProjectHistoryAction" AS ENUM ('CREATED', 'UPDATED', 'STATUS_CHANGED', 'OWNER_SET', 'POSITIONS_CHANGED', 'ARCHIVED', 'RESTORED', 'LEFT_BY_INACTIVE');

-- REQ-001 v5 BR-14: the pair (name, code) is unique, so the old unique name index goes (design T4, approved at G2).
DROP INDEX "Organization_name_key";

-- REQ-001 v5 BR-21: organisation code. Expand: add nullable, give existing (sample) organisations a code (design T3),
-- then require it. The migration role owns the table; FORCE RLS is lifted only for the backfill.
ALTER TABLE "Organization" ADD COLUMN "code" TEXT;
ALTER TABLE "Organization" NO FORCE ROW LEVEL SECURITY;
DO $$
DECLARE r RECORD; base TEXT; cand TEXT; i INT;
BEGIN
  FOR r IN SELECT "id", "name" FROM "Organization" WHERE "code" IS NULL ORDER BY "createdAt" LOOP
    base := left(upper(regexp_replace(r."name", '[^A-Za-z]', '', 'g')), 5);
    WHILE length(base) < 3 LOOP base := base || 'X'; END LOOP;
    cand := base; i := 0;
    WHILE EXISTS (SELECT 1 FROM "Organization" WHERE "name" = r."name" AND "code" = cand) LOOP
      i := i + 1; cand := left(base, length(base) - 1) || chr(65 + (i % 26));
    END LOOP;
    UPDATE "Organization" SET "code" = cand WHERE "id" = r."id";
  END LOOP;
END $$;
ALTER TABLE "Organization" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Organization" ALTER COLUMN "code" SET NOT NULL;
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_code_format" CHECK ("code" ~ '^[A-Z]{3,5}$');

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "startDate" DATE NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'IN_DEVELOPMENT',
    "ownerUserId" TEXT,
    "archivedAt" TIMESTAMPTZ(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectPosition" (
    "projectId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "position" "ProjectPositionKind" NOT NULL,

    CONSTRAINT "ProjectPosition_pkey" PRIMARY KEY ("projectId","userId","position")
);

-- CreateTable
CREATE TABLE "ProjectHistory" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorUserId" TEXT,
    "action" "ProjectHistoryAction" NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "ProjectHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectCodeCounter" (
    "organizationId" TEXT NOT NULL,
    "orgCode" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "next" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ProjectCodeCounter_pkey" PRIMARY KEY ("organizationId","orgCode","year")
);

-- CreateIndex
CREATE INDEX "Project_organizationId_archivedAt_idx" ON "Project"("organizationId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Project_organizationId_name_key" ON "Project"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Project_organizationId_code_key" ON "Project"("organizationId", "code");

-- CreateIndex
CREATE INDEX "ProjectPosition_organizationId_userId_idx" ON "ProjectPosition"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "ProjectHistory_projectId_at_idx" ON "ProjectHistory"("projectId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_name_code_key" ON "Organization"("name", "code");

-- AddForeignKey
ALTER TABLE "ProjectPosition" ADD CONSTRAINT "ProjectPosition_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectHistory" ADD CONSTRAINT "ProjectHistory_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Row-level security (REQ-004 BR-2, AC-13): chosen organisation only.
-- ---------------------------------------------------------------------------
ALTER TABLE "Project" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Project" FORCE ROW LEVEL SECURITY;
CREATE POLICY project_current_org ON "Project"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

ALTER TABLE "ProjectPosition" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProjectPosition" FORCE ROW LEVEL SECURITY;
CREATE POLICY project_position_current_org ON "ProjectPosition"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

ALTER TABLE "ProjectHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProjectHistory" FORCE ROW LEVEL SECURITY;
CREATE POLICY project_history_current_org ON "ProjectHistory"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));

ALTER TABLE "ProjectCodeCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProjectCodeCounter" FORCE ROW LEVEL SECURITY;
CREATE POLICY project_code_counter_current_org ON "ProjectCodeCounter"
    USING ("organizationId" = current_setting('app.org_id', true))
    WITH CHECK ("organizationId" = current_setting('app.org_id', true));
