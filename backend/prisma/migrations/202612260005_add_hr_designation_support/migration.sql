-- Add HR designation support and employee profile fields missing from the
-- original Supabase baseline migration. All additions are nullable/defaulted
-- so existing employee records are preserved.
CREATE TABLE "Designation" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "departmentId" UUID,
    "level" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Designation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Designation_code_key" ON "Designation"("code");
CREATE INDEX "Designation_departmentId_isActive_idx" ON "Designation"("departmentId", "isActive");

ALTER TABLE "Employee"
    ADD COLUMN "designationId" UUID,
    ADD COLUMN "employmentType" TEXT NOT NULL DEFAULT 'FULL_TIME',
    ADD COLUMN "dateOfBirth" DATE,
    ADD COLUMN "gender" TEXT,
    ADD COLUMN "address" TEXT,
    ADD COLUMN "workLocation" TEXT;

ALTER TABLE "Designation"
    ADD CONSTRAINT "Designation_departmentId_fkey"
    FOREIGN KEY ("departmentId") REFERENCES "Department"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Employee"
    ADD CONSTRAINT "Employee_designationId_fkey"
    FOREIGN KEY ("designationId") REFERENCES "Designation"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
