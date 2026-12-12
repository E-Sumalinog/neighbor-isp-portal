import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  queueAdminNotification,
  queueNotification,
} from "@/lib/notifications";
import { writeAuditLog } from "@/lib/audit";
import {
  addManilaCalendarDays,
  buildSevenDayPaymentReminderText,
  buildDueDateForMonth,
  daysBetweenManilaDates,
  formatManilaDate,
} from "@/lib/billing";
import { verifyCronAuthorization } from "@/lib/cron-auth";
import { readSessionCookie } from "@/lib/auth";

async function runBilling(
  request: Request,
  body: Record<string, unknown>
) {
  try {
    const mode: "generate_invoices" | "run_cutoff" | "both" | "reset_month" =
      body.mode === "generate_invoices" ||
      body.mode === "run_cutoff" ||
      body.mode === "reset_month"
        ? body.mode
        : "both";
    if (body.mode !== undefined && !["generate_invoices", "run_cutoff", "both", "reset_month"].includes(String(body.mode))) {
      return NextResponse.json({ error: "Invalid billing mode" }, { status: 400 });
    }

    const cronAuth = verifyCronAuthorization(request);
    const isCron = cronAuth === "authorized";
    let actor = "billing-cron";
    let organizationIds: string[] = [];
    if (!isCron) {
      const cookieValue = request.headers
        .get("cookie")
        ?.split("; ")
        .find((item) => item.startsWith("neighbor-isp-session="))
        ?.slice("neighbor-isp-session=".length);
      const session = readSessionCookie(cookieValue);
      if (
        request.method !== "POST" ||
        session?.role !== "ADMIN" ||
        !session.organizationId ||
        mode === "reset_month"
      ) {
        return NextResponse.json(
          {
            error:
              cronAuth === "missing-secret"
                ? "CRON_SECRET is not configured"
                : "Unauthorized",
          },
          { status: cronAuth === "missing-secret" ? 503 : 401 }
        );
      }
      organizationIds = [session.organizationId];
      actor = session.username;
    } else {
      const organizations = await prisma.organization.findMany({
        select: { id: true },
      });
      organizationIds = organizations.map((organization) => organization.id);
    }

    const organizations = organizationIds.map((id) => ({ id }));
    const billingMonth = String(
      body.billingMonth || new Date().toISOString().slice(0, 7)
    ).trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(billingMonth)) {
      return NextResponse.json(
        { error: "billingMonth must be YYYY-MM" },
        { status: 400 }
      );
    }

    const rawOverride =
      body.amount !== undefined && String(body.amount).trim() !== ""
        ? String(body.amount).trim()
        : null;
    const overrideNum = rawOverride !== null ? Number(rawOverride) : NaN;
    const validOverride =
      rawOverride !== null && !Number.isNaN(overrideNum) && overrideNum >= 0
        ? rawOverride
        : null;

    let deletedInvoices = 0;
    let createdInvoices = 0;
    let markedPastDue = 0;
    let manualSuspensionNotices = 0;
    let queuedNotifications = 0;

    if (mode === "reset_month") {
      const removed = await prisma.invoice.deleteMany({
        where: { billingMonth, organizationId: { in: organizationIds } },
      });
      deletedInvoices = removed.count;

      await Promise.all(
        organizations.map((organization) =>
          writeAuditLog({
            action: "BILLING_AUTOMATION_RUN",
            entityType: "Billing",
            organizationId: organization.id,
            actor,
            details: { mode, billingMonth },
          })
        )
      );

      return NextResponse.json({
        ok: true,
        mode,
        billingMonth,
        deletedInvoices,
      });
    }

    if (mode === "generate_invoices" || mode === "both") {
      const eligibleClients = await prisma.client.findMany({
        where: {
          organizationId: { in: organizationIds },
          status: { in: ["ACTIVE", "PAST_DUE"] },
        },
        include: {
          plan: true,
          invoices: {
            where: { billingMonth },
            select: { id: true },
          },
        },
      });

      for (const client of eligibleClients) {
        if (client.invoices.length > 0) continue;

        const planPriceNum = Number(client.plan.monthlyPrice);
        const hasPlanPrice =
          !Number.isNaN(planPriceNum) && planPriceNum > 0;
        const invoiceAmount = hasPlanPrice
          ? String(client.plan.monthlyPrice)
          : validOverride ?? String(client.plan.monthlyPrice);

        const suffix = client.accountNumber.replace(/[^A-Za-z0-9]/g, "");
        const invoiceNumber = `INV-${billingMonth.replace("-", "")}-${suffix}-${Date.now()
          .toString()
          .slice(-4)}`;

        await prisma.invoice.create({
          data: {
            organizationId: client.organizationId,
            invoiceNumber,
            clientId: client.id,
            billingMonth,
            amount: invoiceAmount,
            dueDate: buildDueDateForMonth(billingMonth, client.billingDay),
            status: "UNPAID",
          },
        });
        createdInvoices += 1;
      }

      for (const organization of organizations) {
        const usageReset = await prisma.client.updateMany({
          where: {
            organizationId: organization.id,
            OR: [
              { usagePeriod: null },
              { usagePeriod: { not: billingMonth } },
            ],
          },
          data: {
            rxMbps: 0,
            txMbps: 0,
            totalRxMb: 0,
            totalTxMb: 0,
            usagePeriod: billingMonth,
          },
        });
        await writeAuditLog({
          action: "BILLING_AUTOMATION_RUN",
          entityType: "Usage",
          organizationId: organization.id,
          actor,
          details: {
            billingMonth,
            resetClients: usageReset.count,
          },
        });
      }
    }

    if (mode === "run_cutoff" || mode === "both") {
      const now = new Date();
      const openInvoices = await prisma.invoice.findMany({
        where: {
          organizationId: { in: organizationIds },
          status: { in: ["UNPAID", "PAST_DUE"] },
        },
        include: {
          client: {
            include: { plan: true },
          },
        },
      });

      for (const inv of openInvoices) {
        const daysUntilDue = daysBetweenManilaDates(now, inv.dueDate);

        if (
          daysUntilDue === 7 &&
          !inv.reminder7dSent
        ) {
          const queued = await queueNotification({
            organizationId: inv.organizationId,
            telegramChatId: inv.client.telegramChatId,
            email: inv.client.email,
            phone: inv.client.phone,
            text: buildSevenDayPaymentReminderText(
              inv.client.fullName,
              inv.invoiceNumber,
              inv.amount.toString(),
              formatManilaDate(inv.dueDate)
            ),
          });
          queuedNotifications += queued;
          if (queued > 0) {
            await prisma.invoice.update({
              where: { id: inv.id },
              data: { reminder7dSent: true },
            });
          }
        }

        if (
          daysUntilDue === 0 &&
          !inv.dueTodaySent
        ) {
          const queued = await queueNotification({
            organizationId: inv.organizationId,
            telegramChatId: inv.client.telegramChatId,
            email: inv.client.email,
            phone: inv.client.phone,
            text:
              `Payment reminder: invoice ${inv.invoiceNumber} for PHP ${inv.amount.toString()} ` +
              `is due today, ${formatManilaDate(inv.dueDate)}. Please settle it today to avoid ` +
              `service suspension after the ${inv.client.gracePeriodDays}-day grace period.`,
          });
          queuedNotifications += queued;
          if (queued > 0) {
            await prisma.invoice.update({
              where: { id: inv.id },
              data: { dueTodaySent: true },
            });
          }
        }

        if (daysUntilDue < 0 && inv.status === "UNPAID") {
          const updated = await prisma.invoice.updateMany({
            where: {
              id: inv.id,
              organizationId: inv.organizationId,
              status: "UNPAID",
            },
            data: { status: "PAST_DUE" },
          });
          markedPastDue += updated.count;
        }

        const graceDays = Math.max(
          0,
          Math.trunc(inv.client.gracePeriodDays ?? 7)
        );
        const daysUntilCutoff = daysUntilDue + graceDays;
        const cutoffDate = addManilaCalendarDays(inv.dueDate, graceDays);

        if (
          daysUntilCutoff === 1 &&
          !inv.cutoffNoticeSent
        ) {
          const queued = await queueNotification({
            organizationId: inv.organizationId,
            telegramChatId: inv.client.telegramChatId,
            email: inv.client.email,
            phone: inv.client.phone,
            text:
              `Final payment reminder: invoice ${inv.invoiceNumber} for PHP ${inv.amount.toString()} ` +
              `is overdue. Please pay by ${formatManilaDate(cutoffDate)} to avoid service suspension. ` +
              `If you have already paid, contact Neighbor ISP with your payment reference.`,
          });
          queuedNotifications += queued;
          if (queued > 0) {
            await prisma.invoice.update({
              where: { id: inv.id },
              data: { cutoffNoticeSent: true },
            });
          }
        }

        const daysOverdue = -daysUntilDue;
        if (daysOverdue > 0 && daysOverdue >= graceDays) {
          const subject = `Manual suspension review: ${inv.invoiceNumber}`;
          const queued = await prisma.$transaction(async (tx) => {
            const lockedInvoice = await tx.$queryRaw<{ id: string }[]>`
              SELECT "id"
              FROM "Invoice"
              WHERE "id" = ${inv.id}
                AND "organizationId" = ${inv.organizationId}
                AND "status" IN ('UNPAID', 'PAST_DUE')
              FOR UPDATE
            `;
            if (lockedInvoice.length === 0) return 0;

            const existingNotice = await tx.notificationOutbox.findFirst({
              where: {
                organizationId: inv.organizationId,
                subject: { in: [subject, `[TEST] ${subject}`] },
              },
              select: { id: true },
            });
            if (existingNotice) return 0;

            const currentClient = await tx.client.findFirst({
              where: {
                id: inv.clientId,
                organizationId: inv.organizationId,
                status: { notIn: ["SUSPENDED", "TERMINATED"] },
              },
              select: {
                id: true,
                accountNumber: true,
                fullName: true,
                status: true,
              },
            });
            if (!currentClient) return 0;

            return queueAdminNotification(
              {
                organizationId: inv.organizationId,
                subject,
                text:
                  `Manual suspension review required: ${currentClient.fullName} ` +
                  `(${currentClient.accountNumber}) has unpaid invoice ${inv.invoiceNumber} ` +
                  `for PHP ${inv.amount.toString()}, due ${formatManilaDate(inv.dueDate)}. ` +
                  `The ${graceDays}-day grace period has ended. Verify payment, then suspend ` +
                  `the service manually in MikroTik if it remains unpaid. The portal did not ` +
                  `change the subscriber status or queue a router job.`,
              },
              tx
            );
          });
          if (queued > 0) {
            manualSuspensionNotices += 1;
            queuedNotifications += queued;
          }
        }
      }
    }

    await Promise.all(
      organizations.map((organization) =>
        writeAuditLog({
          action: "BILLING_AUTOMATION_RUN",
          entityType: "Billing",
          organizationId: organization.id,
          actor,
          details: { mode, billingMonth },
        })
      )
    );

    return NextResponse.json({
      ok: true,
      mode,
      billingMonth,
      deletedInvoices,
      createdInvoices,
      markedPastDue,
      manualSuspensionNotices,
      queuedNotifications,
    });
  } catch (error) {
    console.error("POST /api/cron/billing error:", error);
    return NextResponse.json(
      { error: "Failed to run billing automation" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  return runBilling(request, {
    mode: url.searchParams.get("mode") ?? "both",
    billingMonth: url.searchParams.get("billingMonth") ?? undefined,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  return runBilling(request, body);
}