CREATE TYPE "ClientWorkflowStatus" AS ENUM ('PENDING', 'COMPLETED');
ALTER TABLE "Client" ADD COLUMN "workflowStatus" "ClientWorkflowStatus" NOT NULL DEFAULT 'PENDING';