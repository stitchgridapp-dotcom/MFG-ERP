# Implementation status

## Implemented in source
- Single-company PostgreSQL Prisma data model covering shared administration, employees, daily tasks/reports, approvals, attachments, notifications, clients/orders/order items, sampling, suppliers, materials, purchase orders, inventory transactions, production plans/records, QC, dispatch, invoices, payments, expenses, payroll, karigar assignments and order costing.
- Express 5 REST API foundation, Zod validation, Pino logging, Swagger/OpenAPI development docs, Helmet, CORS allowlists and request limits.
- JWT access authentication and rotating refresh sessions stored as hashes; database-backed session checks for HTTP and Socket.IO.
- RBAC, protected OWNER role, sensitive permission-grant restrictions, and owner lockout protection.
- Management APIs for users, roles, permissions, departments and employee records.
- Sales APIs for clients and sales orders with line items.
- Operational API foundation for samples, suppliers, materials, purchase orders, production plans/records, QC inspections, dispatches, invoices, payments, expenses, payroll, karigar assignments and order costing, with Zod validation, pagination and audit writes.
- Inventory ledger writes and derived balances; stock-out is guarded against negative stock and uses serializable database transactions.
- Approval request/review APIs, per-user notification inbox/read state, daily employee reports and an initial overview report.
- Daily task APIs with assignee/creator access rules and in-app assignment notification.
- Audit writes in the same transaction as supported mutations; append-only PostgreSQL trigger script supplied.
- BullMQ queues for email, PDF, report export and reminders. Reminder processor persists in-app notifications. Unconfigured email/PDF/export workers fail visibly rather than report false success.
- Production env validation requires HTTPS origins, TLS/authenticated Redis, PostgreSQL TLS and explicit trusted proxy hop count.

## Not yet implemented end-to-end
- Department-specific end-to-end workflows still need completion and integration: sampling version/submission/client-approval lifecycle; sourcing RFQs/vendor comparisons and PO item receiving; production routing/capacity/material issue; QC rework/re-inspection; dispatch packing/partial shipments; accounts receivable/payable reconciliation; HR attendance/leave and payroll policy; karigar piece-rate/work allocation; and approval actions linked to business state transitions.
- Inventory currently records manual IN/OUT/ADJUSTMENT movements; purchase-order receiving, production consumption, returns, warehouse/bin locations, valuation and reconciliation are not yet connected.
- Costing currently stores cost components and validates the entered selling price against their sum; company-approved costing formulas, tax/accounting rules, payroll calculations and approval matrix still require confirmation.
- Document upload/download is not complete until a private storage provider, signed URL policy, file-type scanning and retention rules are configured. Reports are an initial summary, not the full analytics/export suite.
- Actual SMTP/email provider, PDF templates/renderer, report-export formats/storage and reminder schedules.
- Browser HttpOnly refresh-cookie + CSRF integration, MFA/password reset/account lockout, distributed Redis-backed HTTP rate limiting, file scanning/storage adapter, monitoring and backup automation.

## Migration and validation blockers
- The previous migration represented a tenant-based schema and is intentionally replaced by a guard that prevents accidental deployment. Back it up and generate a fresh single-company baseline migration from the current schema before running migrate deploy.
- Apply prisma/audit-log-append-only.sql after the new baseline migration.
- Automated validation could not be executed from this connected workspace because the remote shell fails to start (powershell.exe is unavailable). Therefore Prisma format/validate/generate, npm tests, dependency audit and runtime checks are not certified.
- Do not deploy this backend to production until migration generation, disposable-database migration, full test run and security review pass.