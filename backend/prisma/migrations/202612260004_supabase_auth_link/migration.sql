-- Link the ERP profile to the identity managed by Supabase Auth.
-- Keep the existing ERP User.id as the internal primary key so all ERP
-- foreign keys, RBAC assignments, employee links and audit history remain stable.
ALTER TABLE "User"
  ADD COLUMN "supabaseAuthId" UUID;

CREATE UNIQUE INDEX "User_supabaseAuthId_key"
  ON "User"("supabaseAuthId");

-- Supabase owns the authentication identity; ERP owns the employee profile.
-- This FK prevents dangling links without changing existing User IDs.
ALTER TABLE "User"
  ADD CONSTRAINT "User_supabaseAuthId_fkey"
  FOREIGN KEY ("supabaseAuthId")
  REFERENCES auth.users(id)
  ON DELETE SET NULL
  ON UPDATE CASCADE;
