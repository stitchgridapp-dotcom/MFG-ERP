-- SAFETY GUARD:
-- This migration was authored for an obsolete multi-tenant schema.
-- Meldima is a single-company internal ERP. Do NOT apply this migration.
-- Generate a new baseline from the current prisma/schema.prisma before migrating.
DO $$
BEGIN
  RAISE EXCEPTION 'Obsolete tenant-based migration blocked. Generate a fresh migration from the current single-company Prisma schema before deployment.';
END
$$;
