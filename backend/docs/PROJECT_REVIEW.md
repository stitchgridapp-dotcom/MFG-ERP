# Meldima ERP Backend - Engineering Review

Review date: 2026-12-26

## Scope and verification boundary

This review covers the connected backend workspace. The source files were updated through the connected workspace file tools. The connected shell currently fails with `spawn powershell.exe ENOENT`, so Prisma validation, client generation, migrations, tests and startup were not executed. Do not treat this as a verified build or production-ready system.

## Implemented in this pass

- Strengthened tenant-aware foreign keys for UserRole, RolePermission and RefreshSession.
- Added an initial PostgreSQL migration at `prisma/migrations/202612260001_init/migration.sql`.
- Added authenticated, tenant-scoped management APIs for users, roles, role permissions and departments.
- Added Zod request validation and permission checks.
- User creation stores a bcrypt password and creates the account as INVITED; an authorized administrator can activate it.
- Disabling a user revokes active refresh sessions.
- Protected the system OWNER role from deletion and wildcard permission removal; wildcard cannot be granted to ordinary roles.
- Added management audit events and common Prisma conflict responses.
- Updated owner bootstrap to seed permissions, departments and the OWNER role using the revised schema.

## Management endpoints

All endpoints below require a Bearer access token. Tenant identity is derived from the authenticated session, not request body/query input.

- GET/POST /api/v1/management/users
- PATCH /api/v1/management/users/:id
- PUT /api/v1/management/users/:id/roles
- GET/POST /api/v1/management/roles
- PATCH/DELETE /api/v1/management/roles/:id
- PUT /api/v1/management/roles/:id/permissions
- GET /api/v1/management/permissions
- GET/POST /api/v1/management/departments
- PATCH /api/v1/management/departments/:id

## Remaining blockers

1. Run Prisma format, validate and generate; reconcile any schema/migration mismatch before applying.
2. Run migration on a disposable PostgreSQL database and run automated tests.
3. Add pagination/search/filtering and more integration tests for tenant isolation and role assignment.
4. Confirm whether account invitations should use a temporary password, invitation link or admin-set password.
5. Browser refresh token cookie/CSRF strategy, shared rate limiting and immediate Socket.IO revocation remain to be completed.
6. Real email/PDF/report/reminder processors and secure file upload remain pending.
7. Sales, Sampling, Sourcing, Inventory, Production, QC, Dispatch, Accounts, HR and Karigar business workflows remain pending until their exact business states, approval authority and transitions are confirmed.

## Status

The tenant-aware database foundation and initial management API source have been implemented, but runtime validation is blocked by the connected shell failure. Do not run the owner bootstrap or use production data until Prisma validation, migration and tests pass.
