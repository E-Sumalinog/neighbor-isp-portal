import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function buildDueDateForMonth(billingMonth: string, billingDay: number): Date {
  const [yearStr, monthStr] = billingMonth.split("-");
  const year = Number(yearStr) || 2026;
  const monthIdx = (Number(monthStr) || 12) - 1;
  const lastDayOfMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(Number(billingDay) || 15, 1), lastDayOfMonth);
  return new Date(Date.UTC(year, monthIdx, safeDay, 23, 59, 59));
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const mode: "generate_invoices" | "run_cutoff" | "both" | "reset_month" =
      body.mode ?? "both";
    const billingMonth: string = String(body.billingMonth || "2026-12").trim();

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
    let suspendedClients = 0;
    let queuedSuspendJobs = 0;

    if (mode === "reset_month") {
      const removed = await prisma.invoice.deleteMany({
        where: { billingMonth },
      });
      deletedInvoices = removed.count;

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
    }

    if (mode === "run_cutoff" || mode === "both") {
      const now = new Date();
      const openInvoices = await prisma.invoice.findMany({
        where: {
          status: { in: ["UNPAID", "PAST_DUE"] },
        },
        include: {
          client: {
            include: { plan: true },
          },
        },
      });

      for (const inv of openInvoices) {
        if (inv.dueDate < now && inv.status === "UNPAID") {
          await prisma.invoice.update({
            where: { id: inv.id },
            data: { status: "PAST_DUE" },
          });
          markedPastDue += 1;
        }

        const graceMs = (inv.client.gracePeriodDays ?? 7) * 24 * 60 * 60 * 1000;
        const cutoffDate = new Date(inv.dueDate.getTime() + graceMs);

        if (
          now > cutoffDate &&
          inv.client.status !== "SUSPENDED" &&
          inv.client.status !== "TERMINATED"
        ) {
          await prisma.$transaction(async (tx) => {
            await tx.client.update({
              where: { id: inv.clientId },
              data: { status: "SUSPENDED" },
            });
            suspendedClients += 1;

            const existingPending = await tx.routerJob.findFirst({
              where: {
                clientId: inv.clientId,
                action: "SUSPEND_CLIENT",
                status: { in: ["PENDING", "RUNNING"] },
              },
            });

            if (!existingPending) {
              await tx.routerJob.create({
                data: {
                  clientId: inv.clientId,
                  action: "SUSPEND_CLIENT",
                  payload: {
                    pppoeUsername: inv.client.pppoeUsername,
                    routerProfile: inv.client.plan.routerProfile,
                    invoiceNumber: inv.invoiceNumber,
                    reason: "GRACE_PERIOD_EXPIRED",
                  },
                  status: "PENDING",
                },
              });
              queuedSuspendJobs += 1;
            }
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      mode,
      billingMonth,
      deletedInvoices,
      createdInvoices,
      markedPastDue,
      suspendedClients,
      queuedSuspendJobs,
    });
  } catch (error) {
    console.error("POST /api/cron/billing error:", error);
    return NextResponse.json(
      { error: "Failed to run billing automation" },
      { status: 500 }
    );
  }
}