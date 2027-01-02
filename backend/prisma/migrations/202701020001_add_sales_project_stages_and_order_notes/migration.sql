-- AlterTable
ALTER TABLE "SalesOrder"
ADD COLUMN IF NOT EXISTS "notes" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "sales_project_stages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "projectId" UUID NOT NULL,
    "stageKey" TEXT NOT NULL,
    "stageLabel" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "progressPercent" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "notes" TEXT,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_project_stages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "sales_project_stages_projectId_stageKey_key" ON "sales_project_stages"("projectId", "stageKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sales_project_stages_projectId_sortOrder_idx" ON "sales_project_stages"("projectId", "sortOrder");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'sales_project_stages_projectId_fkey'
    ) THEN
        ALTER TABLE "sales_project_stages"
        ADD CONSTRAINT "sales_project_stages_projectId_fkey"
        FOREIGN KEY ("projectId") REFERENCES "sales_projects"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
