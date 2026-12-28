# Meldima MFG ERP Backend

Internal, single-company manufacturing ERP API for Meldima Comfort Pvt. Ltd. This is not a public multi-tenant SaaS product.

## Stack
- Node.js 20+, JavaScript, Express 5 REST API
- PostgreSQL + Prisma ORM
- JWT access tokens + rotating, hashed refresh-token sessions
- RBAC permission policies
- Socket.IO authenticated real-time channel
- Swagger/OpenAPI in non-production environments
- Zod request validation and Pino structured logging
- Redis + BullMQ queue infrastructure

## ERP domains in the data model
Administration/users/roles/departments/employees; Sales clients and orders; Sampling; Sourcing and suppliers; Inventory and materials; Production planning and records; Quality inspections; Dispatch; Accounts invoices, payments and expenses; HR payroll; Karigar assignments; daily tasks/reports; notifications; attachments; approvals; permanent audit events.

The database model provides shared records and identifiers. Exact company-specific process transitions, costing formulas, stock valuation, payroll rules, approval matrix and department hand-off rules must be confirmed before those workflows can safely be automated.

## API foundation
- POST /api/v1/auth/login
- POST /api/v1/auth/refresh
- POST /api/v1/auth/logout
- GET /api/v1/health
- Management users, roles, permissions, departments and employee records under /api/v1/management
- Daily task listing/assignment/update under /api/v1/tasks, with assignee/creator visibility and manager override
- Sales client and sales-order CRUD under /api/v1/sales, including order line items and transaction-bound audit entries
- ERP operational APIs under /api/v1/erp for samples, suppliers, materials, purchase orders, production plans/records, quality inspections, dispatches, invoices, payments, expenses, payroll, karigar assignments and order costing
- Inventory transaction ledger and derived stock balances; negative stock is rejected and writes use serializable transactions
- Approval request/review endpoints, per-user notifications, daily employee reports and an initial management overview report

All management endpoints require a valid access token and permission. User status and refresh-session revocation are checked against PostgreSQL on every authenticated HTTP request and Socket.IO handshake. Permissions are reloaded from the database rather than trusted from stale JWT claims.

## Setup
1. Configure PostgreSQL and Redis.
2. Copy .env.example to .env; set strong, unique access and refresh secrets.
3. Run npm ci.
4. Run npm run db:validate and npm run prisma:generate.
5. The existing migration folder is intentionally blocked because it describes the retired tenant-based schema. Back it up, remove/rename that old migration folder locally, then create a fresh baseline with `npx prisma migrate dev --name init_single_company` against a disposable database. Do not run `migrate deploy` while the guard migration exists.
6. Verify the generated SQL and apply it to a disposable database first; run tests before pointing at company data.
7. Apply `prisma/audit-log-append-only.sql` after the baseline migration to enforce append-only audit rows at the database layer.
8. Set OWNER_NAME, OWNER_EMAIL, OWNER_PASSWORD and run npm run bootstrap:owner.
9. Remove the bootstrap password from the environment and start with npm run dev.

See docs/IMPLEMENTATION_STATUS.md for the exact implemented boundary and outstanding modules.

## Background jobs
BullMQ queues are provisioned for email, PDF, report exports and scheduled reminders. The scheduled-reminder worker validates its payload and persists an in-app Notification. Email, PDF and report-export workers deliberately fail jobs until their provider/template/report adapters are configured; they do not silently mark unprocessed jobs as successful.

## Security boundary / remaining validation
No system can be guaranteed loophole-free. Before production: run schema generation and migrations, full automated tests, dependency audit, penetration testing, configure TLS/private networking/least-privilege DB user, correct trusted proxy hops, browser refresh-cookie + CSRF policy, shared rate limiting/account lockout, secure attachment storage/scanning, backup restore tests and monitoring. Never expose Redis or PostgreSQL publicly.