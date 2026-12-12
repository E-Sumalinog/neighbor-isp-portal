# Neighbor ISP API

All portal APIs require a valid signed session cookie unless noted otherwise.
The session cookie is issued by `POST /api/auth/login`.

## Authentication and roles

- `POST /api/auth/login` accepts `username` and `password`.
- `POST /api/auth/logout` clears the session.
- `GET /api/auth/session` returns the active username, role, and organization.
- The environment-configured account is `PLATFORM_OWNER`; it can manage
  organizations only.
- `ADMIN` and `VIEWER` users belong to exactly one organization. `ADMIN` can
  mutate only that organization's records; `VIEWER` is read-only.
- Platform owners create organizations and staff through `/platform`.
- Every tenant data query is scoped to the organization bound into the signed
  session; organization IDs supplied in request bodies do not grant access.

## Platform owner endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/platform/organizations` | List organizations and staff |
| POST | `/api/platform/organizations` | Create an organization and initial user |
| POST | `/api/platform/organizations/:id/users` | Add a tenant admin or viewer |

## Operational endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/subscribers` | List subscribers and invoices |
| POST | `/api/subscribers` | Create subscriber and provisioning job |
| PATCH | `/api/subscribers/:id` | Update subscriber |
| DELETE | `/api/subscribers/:id` | Queue RouterOS secret deletion |
| GET | `/api/plans` | List plans |
| POST | `/api/plans` | Create plan |
| PATCH | `/api/plans/:id` | Update plan and queue speed updates |
| DELETE | `/api/plans/:id` | Delete unused plan |
| GET | `/api/invoices` | List invoices |
| POST | `/api/invoices` | Create invoice |
| GET | `/api/reports/billing?month=YYYY-MM` | Read tenant-scoped billing-cycle collections and receivables aging |
| POST | `/api/invoices/:id/pay` | Record payment and restore suspended service |
| POST | `/api/invoices/:id/online-payment` | Create or reuse a manual GCash instruction link |
| GET | `/api/public-payments/gcash-qr/:token` | Display or download the receiver QR for a valid invoice link |
| GET | `/api/invoices/export` | Download invoice ledger as CSV |
| GET | `/api/invoices/:id/pdf` | Download a tenant-scoped invoice PDF |
| POST | `/api/invoices/reconcile?mode=preview` | Validate a payment CSV without changing records |
| POST | `/api/invoices/reconcile?mode=import` | Import valid exact-amount payments |
| GET | `/api/router-jobs` | List jobs and pending count |
| POST | `/api/router-jobs` | Queue or coalesce a RouterOS job |
| PATCH | `/api/router-jobs` | Retry a failed job |
| GET | `/api/wan` | Read WAN and PPPoE telemetry |
| GET | `/api/audit-logs` | Read recent administrative activity |
| GET | `/api/notifications` | Read notification outbox |
| GET, POST | `/api/notifications/process` | Process pending deliveries |
| GET | `/api/events` | Subscribe to Server-Sent Events for data changes |

Active RouterOS jobs are unique per subscriber and action. Repeating a request
reuses the active job; a pending job receives the latest payload, while a
processing job is left untouched. A duplicate request returns the existing job
with `created: false` and HTTP `200`. Retrying a failed job returns HTTP `409`
if the same action is already active.

## Manual payment CSV reconciliation

Post CSV text as `text/csv` to `/api/invoices/reconcile?mode=preview` first,
then post it to `?mode=import` to apply valid rows. The CSV is limited to 500 KB
and 1000 data rows. Required columns are `invoiceNumber`, `amount`, `paidAt`,
and `paymentMethod`; `referenceNo` is optional. `paidAt` must be a date in
`YYYY-MM-DD` form or an ISO timestamp. Amounts must exactly equal the invoice
amount; partial payments are rejected. Duplicate invoice rows in one file are
rejected, and already-paid invoices are reported without being paid twice.

Each imported invoice, any required restoration job, notification outbox
records, and the audit log entry commit transactionally. Each row returns a
status and explanation; review conflicts and rejected rows before retrying.

## Manual GCash QR payments

Set `APP_BASE_URL` to the portal URL used by subscribers and
`GCASH_ORGANIZATION_ID` to the one organization whose payments go to this QR.
The organization check prevents other ISP tenants from accidentally issuing
links to the same receiver. The official QR image is kept at
`private-assets/gcash-receiver-qr.png` and is intentionally excluded from Git;
copy it to private runtime storage on any deployment. The QR endpoint returns
the image only for a valid, pending invoice link.

An organization admin can create a shareable instructions link from an unpaid
invoice. The subscriber sees the invoice amount and cycle, can view/download
the receiver QR, and is told to verify the recipient and include the invoice
number as a reference where supported. The link is queued to configured
email/SMS/Telegram channels where available.

This is a manual transfer, not a payment-gateway integration. The app receives
no GCash confirmation, and opening or downloading the QR never marks an
invoice paid. Verify the transfer in the GCash account, then record it with
**Mark Paid** or payment CSV reconciliation; that existing process handles
notifications and restoration. Transfer fees may apply. Apply the payment
migration to the intended test database before creating links.

## Invoice PDF

`GET /api/invoices/:id/pdf` downloads a one-page invoice PDF for an invoice in
the signed-in user's organization. It includes the organization and subscriber
names, account, plan, billing period, amount, dates, status, and recorded
payment details. The document is a basic billing invoice, not a tax-compliant
receipt; tax IDs, registered addresses, and tax breakdowns are not configured.

## Scheduled endpoints

Scheduled calls to `GET`/`POST /api/cron/billing` and
`GET`/`POST /api/notifications/process` require `CRON_SECRET`. Send:

```http
Authorization: Bearer <CRON_SECRET>
```

An authenticated tenant ADMIN may use `POST /api/cron/billing` to generate
invoices or run cutoff for their own organization only. Tenant users cannot
run `reset_month`; that destructive mode is reserved for Cron authorization.
Tenant admins may also manually process only their organization's notification
outbox.

Vercel cron schedules are declared in `vercel.json`: billing/cutoff runs daily
at 02:00 UTC, and notification delivery runs every five minutes. Vercel must
have the same `CRON_SECRET` configured as the application.

The daily cutoff run uses Philippines calendar dates. It sends subscriber
reminders 7 days before and on the due date, plus a final warning one day
before the configured grace period ends. Once the grace period ends, it queues
an admin-only manual suspension notice using `NOTIFICATION_ADMIN_EMAIL` and/or
`NOTIFICATION_ADMIN_TELEGRAM_CHAT_ID` (or the configured generic webhook).
It marks the invoice past due but does not change the subscriber to SUSPENDED
or queue a RouterOS suspend job; staff must verify payment and suspend service
manually in MikroTik. Test mode redirects notifications to the static test
destinations instead.

Billing request body:

```json
{
  "mode": "both",
  "billingMonth": "2026-12",
  "amount": "799.00"
}
```

Supported modes are `generate_invoices`, `run_cutoff`, `both`, and
`reset_month`. The last mode requires Cron authorization. If omitted,
`billingMonth` defaults to the current UTC month.

## Notification webhooks

Email can be delivered through Gmail-compatible SMTP by setting
`EMAIL_SMTP_HOST`, `EMAIL_SMTP_PORT`, `EMAIL_SMTP_SECURE`, `EMAIL_SMTP_USER`,
`EMAIL_SMTP_PASSWORD`, and optionally `EMAIL_FROM`. For Gmail, use an App
Password; do not use the normal account password. Alternatively, the outbox
sends JSON to `EMAIL_WEBHOOK_URL` and `SMS_WEBHOOK_URL`:

```json
{
  "channel": "EMAIL",
  "recipient": "subscriber@example.com",
  "subject": "Neighbor ISP notification",
  "text": "Message body"
}
```

SMS uses the same shape with `"channel": "SMS"` and a phone number recipient.
Webhook endpoints should return HTTP 2xx. Failed deliveries retry with
bounded exponential backoff and stop after five attempts.

### Safe local notification tests

Set `NOTIFICATION_TEST_MODE=true`, `NOTIFICATION_TEST_EMAIL`, and
`NOTIFICATION_TEST_TELEGRAM_CHAT_ID` in the server environment. While test
mode is enabled, all queued notification events are redirected to those
configured email/Telegram test destinations; subscriber destinations, SMS,
and generic webhooks are suppressed. Configure `TELEGRAM_BOT_TOKEN` as well.
Telegram requires a chat ID, not a phone number; the Telegram user must start
the bot before it can receive messages.

The Notifications page shows readiness without exposing credentials and has
per-channel **Preview sample** buttons. Each sends a sample 7-day billing
reminder (invoice `NISP-DEMO-001`) to the static test destination and records it
in the outbox. Gmail SMTP sends a formatted HTML email with a plain-text
fallback; Telegram receives the reminder as plain text. No subscriber account
is used for the preview. In local development, pending messages can be
processed manually; the five-minute Cron schedule runs only where the
deployment platform's scheduler is enabled. Turn test mode off only when
provider credentials and subscriber destinations are ready for real delivery.

## SSE contract

`GET /api/events` emits an event named `refresh` whenever a client, invoice,
RouterJob, or NotificationOutbox record changes:

```text
event: refresh
data: {"revision":"...","timestamp":"..."}
```
