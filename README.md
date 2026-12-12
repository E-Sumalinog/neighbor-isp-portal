Neighbor ISP is a Next.js management portal backed by Neon PostgreSQL and a
separate MikroTik worker.

See [PROJECT_SCOPE.md](./PROJECT_SCOPE.md) for the implemented scope and the
remaining production requirements.
See [API.md](./API.md) for endpoint, authentication, SSE, and webhook contracts.

## Getting Started

Copy `.env.example` to `.env.local`, set `DATABASE_URL`, and apply migrations:

```bash
npx prisma migrate deploy
npx prisma generate
```

Stop the worker while applying migrations that affect queue or tenant data,
then deploy portal code after the migrations succeed. Verify the database URL
before applying migrations; production databases should be backed up first.

Run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000).

The worker runs from `../mikrotik-worker`:

```bash
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python worker.py
```

Use `ROUTER_MODE=mock` for local JSON simulation. Mock state is isolated per
organization. Live RouterOS mode is disabled until tenant-specific router
credentials and hardware isolation are implemented and tested.

Set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET` (32+ characters), and
`CRON_SECRET` before starting/deploying the portal. The environment-configured
admin is the platform owner. Sign in at `/platform` to create organizations
and their staff accounts; tenant passwords are stored as scrypt hashes.

Vercel scheduling is configured in `vercel.json`: billing/cutoff runs daily at
02:00 UTC and notification delivery runs every five minutes. Add `CRON_SECRET`
as a Vercel environment variable so Cron requests are authorized. Do not expose
these endpoints without the secret. For local testing, use a separate test
database and run the worker in mock mode.

Notification provider environment credentials are currently shared globally
across organizations. In local testing, enable `NOTIFICATION_TEST_MODE` and
configure the static test email and Telegram chat ID so subscriber contacts are
never contacted. Gmail SMTP uses an App Password; Telegram requires a bot token
and chat ID, not a phone number. The Notifications page can send a sample
7-day billing reminder to each static test destination; Gmail delivery includes
formatted HTML with a plain-text fallback. Payment reconciliation supports a
CSV preview followed by an explicit import; it records exact full-invoice
payments only. The
invoice ledger can create a shareable manual GCash QR instruction link. This
does not verify transfers automatically; admins must confirm payment before
marking an invoice paid. Configure `APP_BASE_URL`, `GCASH_ORGANIZATION_ID`, and
the private `private-assets/gcash-receiver-qr.png` file. The QR asset is
excluded from Git and must be placed in private runtime storage for
deployments. See [API.md](./API.md) for setup and payment flow details. Confirm
your Vercel plan supports the five-minute schedule before relying on automated
delivery.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
