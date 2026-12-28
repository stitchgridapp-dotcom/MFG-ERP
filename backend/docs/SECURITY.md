# Security baseline and deployment gate

## Application controls currently in code
- Helmet security headers; explicit CORS allowlists for HTTP and Socket.IO.
- Request body size limits and global/authentication rate limiting.
- Strict Zod request schemas reject unknown properties.
- Separate JWT access/refresh secrets, issuer/audience validation and short-lived access tokens.
- Refresh tokens are stored only as SHA-256 hashes and rotated on refresh.
- Each access token is bound to a refresh-session ID; HTTP and Socket.IO handshakes check active session and current account state against PostgreSQL.
- RBAC permissions are reloaded from the database on authenticated requests; client-provided roles/permissions are not trusted.
- Owner-level role assignment and sensitive permission grants require an existing OWNER; last active OWNER cannot be disabled or removed by ordinary administration.
- Pino redacts authorization headers, cookies, passwords and token fields.
- Sensitive management mutations write audit records in the same database transaction. `prisma/audit-log-append-only.sql` adds a PostgreSQL trigger to reject audit UPDATE/DELETE and should be applied after the baseline migration.
- Production configuration requires HTTPS CORS origins, TLS Redis with authentication, PostgreSQL TLS and an explicitly configured trusted proxy hop count.

## Redis CVE-2025-62507
The CVE affects Redis Open Source versions 8.2.0 through 8.2.2 through the XACKDEL command; the upstream fix is 8.2.3. Use a currently supported patched Redis release (8.2.3 or later if remaining on the 8.2 line), keep Redis private, require authentication, use TLS remotely and apply least-privilege ACLs. The Node.js ioredis client version does not patch the Redis server binary. Verify the actual managed/self-hosted Redis server version and vendor backports. [CVE record](https://www.cve.org/CVERecord?id=CVE-2025-62507).

## Not yet security-certified
This workspace could not execute PowerShell commands, so Prisma validation, client generation, tests, dependency audit and runtime checks remain unverified. No code can be promised loophole-free. Before production, implement/test MFA, password reset, account lockout, browser refresh-cookie/CSRF strategy, secure file storage and malware scanning, audit-log database immutability, backups/restore drills, monitoring, dependency scanning and independent penetration testing. Confirm the reverse-proxy hop count and ensure PostgreSQL/Redis are not publicly exposed.