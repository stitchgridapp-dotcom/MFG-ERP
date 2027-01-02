-- CreateTable
CREATE TABLE IF NOT EXISTS "sales_daily_work_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "employeeId" UUID NOT NULL,
    "workDate" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sales_daily_work_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sales_daily_work_logs_employeeId_idx" ON "sales_daily_work_logs"("employeeId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sales_daily_work_logs_workDate_idx" ON "sales_daily_work_logs"("workDate");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sales_daily_work_logs_employeeId_workDate_idx" ON "sales_daily_work_logs"("employeeId", "workDate");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'sales_daily_work_logs_employeeId_fkey'
    ) THEN
        ALTER TABLE "sales_daily_work_logs"
        ADD CONSTRAINT "sales_daily_work_logs_employeeId_fkey"
        FOREIGN KEY ("employeeId") REFERENCES "Employee"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
