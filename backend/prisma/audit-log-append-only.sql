-- Apply after the fresh single-company baseline migration.
-- Application-level policy: audit events are append-only.
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog records are append-only; UPDATE and DELETE are prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS audit_log_no_mutation ON "AuditLog";
CREATE TRIGGER audit_log_no_mutation
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_mutation();

REVOKE UPDATE, DELETE ON TABLE "AuditLog" FROM PUBLIC;
