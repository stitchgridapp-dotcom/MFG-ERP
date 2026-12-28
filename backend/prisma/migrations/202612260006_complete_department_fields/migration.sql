-- Bring Department columns in line with the current Prisma model.
ALTER TABLE "Department"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "managerEmployeeId" UUID,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
