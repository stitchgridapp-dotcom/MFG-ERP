-- Additive migration for Sales Dashboard models (SalesProject, SalesEnquiry, SalesFollowUp)
-- Preserves all existing Client and SalesOrder rows.

ALTER TABLE "Client"
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "assignedToId" UUID;

CREATE INDEX IF NOT EXISTS "Client_assignedToId_idx" ON "Client"("assignedToId");

CREATE TABLE IF NOT EXISTS "sales_projects" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "projectCode" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "clientId" UUID NOT NULL,
  "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
  "assignedToId" UUID,
  "createdById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sales_projects_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_projects_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "sales_projects_projectCode_key" ON "sales_projects"("projectCode");
CREATE INDEX IF NOT EXISTS "sales_projects_clientId_status_idx" ON "sales_projects"("clientId", "status");
CREATE INDEX IF NOT EXISTS "sales_projects_assignedToId_idx" ON "sales_projects"("assignedToId");

CREATE TABLE IF NOT EXISTS "sales_enquiries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "clientId" UUID NOT NULL,
  "projectId" UUID,
  "subject" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "assignedToId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sales_enquiries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_enquiries_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_enquiries_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "sales_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "sales_enquiries_clientId_status_idx" ON "sales_enquiries"("clientId", "status");
CREATE INDEX IF NOT EXISTS "sales_enquiries_assignedToId_idx" ON "sales_enquiries"("assignedToId");

CREATE TABLE IF NOT EXISTS "sales_follow_ups" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "clientId" UUID NOT NULL,
  "enquiryId" UUID,
  "assignedToId" UUID,
  "purpose" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sales_follow_ups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_follow_ups_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_follow_ups_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "sales_enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "sales_follow_ups_scheduledAt_status_idx" ON "sales_follow_ups"("scheduledAt", "status");
CREATE INDEX IF NOT EXISTS "sales_follow_ups_clientId_idx" ON "sales_follow_ups"("clientId");
CREATE INDEX IF NOT EXISTS "sales_follow_ups_assignedToId_idx" ON "sales_follow_ups"("assignedToId");

ALTER TABLE "SalesOrder"
  ADD COLUMN IF NOT EXISTS "projectId" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SalesOrder_projectId_fkey'
  ) THEN
    ALTER TABLE "SalesOrder"
      ADD CONSTRAINT "SalesOrder_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "sales_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "SalesOrder_projectId_idx" ON "SalesOrder"("projectId");
