# Neighbor ISP Project Scope

## Implemented scope

### Portal

- Next.js 16 App Router dashboard with TypeScript and Tailwind CSS.
- Responsive desktop/mobile layout with persistent light/dark themes.
- Subscriber CRUD, account search, billing/profile filters, PPPoE status,
  session presence, and RouterOS actions.
- Plans and MikroTik profile management with bandwidth and monthly price.
- Invoice creation, billing-cycle generation, payment recording, overdue
  status, timed reminders, and manual suspension alerts after the grace period.
- Billing-cycle reports for billed, collected, and open balances, six-cycle
  collection trends, and current receivables aging.
- Router job queue view with status filters, attempts, payload/error details,
  results, retry controls, and pending counts.
- WAN health, PPPoE session presence, live rates, and cumulative usage.
- Overview metrics for subscribers, collection, unpaid balance, network
  health, and router queue.
- Neon/PostgreSQL health indicator and manual refresh.
- Telegram and generic webhook notification hooks.
- Signed-cookie administrator and read-only viewer authentication.
- Server-enforced role permissions for mutation APIs.
- Platform-owner organization onboarding and staff creation; each tenant user
  belongs to one organization, with tenant data queries scoped to it.
- Audit log for administrative and operational actions.
- Durable notification outbox with bounded retry/backoff and delivery status.
- Database-enforced deduplication of active router jobs by subscriber/action;
  repeated pending commands refresh their payload without changing in-flight
  work.
- Automated tests for authentication, billing dates, retry timing, CSV parsing,
  and PDF generation.
- Automatic 30-second portal data refresh.
- Server-Sent Events for live operational refresh.
- Invoice CSV export.
- Per-invoice PDF download from the organization-scoped invoice ledger.
- Manual payment CSV preview and reconciliation for exact full-invoice
  amounts, including idempotent already-paid handling and queued restore jobs.
- Per-invoice manual GCash QR instruction links with unguessable public tokens,
  tenant receiver scoping, private QR delivery, audit records, and optional
  subscriber notifications. Invoices remain unpaid until staff verify and
  record the transfer.
- Email and SMS notification channels through configured webhooks.
- Gmail-compatible SMTP delivery and safe test-mode recipient redirection for
  email and Telegram, with sample billing-reminder previews, formatted HTML
  email, and a plain-text fallback.
- Philippines-time billing reminders: 7 days before due, on the due date, a
  final subscriber warning before grace ends, then an admin-only manual
  suspension alert; the portal does not suspend the router at that point.
- Idempotent billing-cycle usage rollover.
- Vercel Cron schedules for daily billing/cutoff and five-minute notification
  delivery.
- Prisma schema, generated client, and additive database migrations. Migrations
  are applied to the local test database; apply pending migrations separately
  to each deployment database before using the associated features.
- Environment templates and setup documentation.

### MikroTik worker

- PostgreSQL queue claiming with `FOR UPDATE SKIP LOCKED`.
- Mock JSON router adapter for local development.
- PPPoE session and WAN telemetry synchronization.
- Job retries via failure status and manual portal retry.
- Structured job results and error logging.
- Graceful shutdown and database reconnect behavior.
- Organization-specific mock-router state.
- Mock-router lifecycle tests for provisioning, speed-profile changes,
  suspension/restoration, and deletion.

### Operational safeguards

- Protected billing automation with `CRON_SECRET`.
- No hard-coded production credentials in source templates.
- Migration application requires the worker to be paused and a database backup.
- Portal lint, TypeScript checks, Prisma validation, Python compilation, and
  mock-router lifecycle checks pass; the production portal build succeeds.

## Scope not yet complete

### Required before production launch

- Tenant-user deactivation, password reset, and finer-grained role permissions.
- Hardware acceptance testing against the physical MikroTik device.
- Live RouterOS mode is disabled in this tenant-aware build until per-tenant
  hardware credentials and isolation can be implemented and validated.
- RouterOS profile, firewall/walled-garden, PPPoE server, and WAN-monitoring
  configuration.
- Verification that the Vercel plan supports the configured five-minute
  notification schedule.
- Managed worker deployment, restart policy, health checks, and log retention.
- Database backup, restore, migration, and disaster-recovery procedures.
- Secrets management for Neon, RouterOS, Telegram, and webhook credentials.
- Automated test suite covering API routes, billing transitions, queue
  concurrency, and live RouterOS adapter behavior.

### Product gaps

- Audit coverage does not yet include every low-level database operation.
- Notification provider credentials are global environment settings shared
  across organizations; per-tenant provider settings are not implemented.
- Provider setup remains environment-based; encrypted per-organization
  notification settings and an in-app credential editor are not implemented.
- Manual GCash transfers are not automatically verified; staff must reconcile
  each transfer. Live payment-gateway integration, automatic settlement,
  refunds, and production payment acceptance testing remain unimplemented.
- The receiver QR is stored as a private local asset excluded from Git;
  deployment requires a secure runtime asset-storage setup.
- Invoice export is CSV and individual PDF; CSV reconciliation remains manual
  and accepts exact full invoice amounts only.
- PDF invoices are basic billing statements, not tax-compliant receipts.
- Live RouterOS REST API support is not implemented.
- Hardware-specific validation of ping, interface counters, and session
  identity still depends on the target RouterOS version and configuration.
- Production deployment, migration execution, backup/restore, and tenant data
  isolation still require environment-specific validation before launch.
