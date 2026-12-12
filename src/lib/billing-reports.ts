import { daysBetweenManilaDates } from "@/lib/billing";

export type BillingReportStatus =
  | "UNPAID"
  | "PAST_DUE"
  | "PENDING_VERIFICATION"
  | "PAID"
  | "VOID";

export type BillingReportInvoice = {
  billingMonth: string;
  amount: string | number;
  dueDate: Date | string;
  status: BillingReportStatus;
};

const agingStatuses: BillingReportStatus[] = ["UNPAID", "PAST_DUE"];

function amountInCents(amount: string | number): number {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    throw new Error("Invoice amount must be a non-negative number");
  }
  return Math.round(numericAmount * 100);
}

function amountFromCents(cents: number): number {
  return cents / 100;
}

export function isValidBillingMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
    Number(month.slice(0, 4)) >= 1000;
}

export function getRecentBillingMonths(
  billingMonth: string,
  count = 6
): string[] {
  if (!isValidBillingMonth(billingMonth)) {
    throw new Error("Billing month must use YYYY-MM format");
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("Month count must be a positive integer");
  }

  const [year, month] = billingMonth.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const offset = count - index - 1;
    const date = new Date(Date.UTC(year, month - 1 - offset, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

function summarizeCycle(invoices: BillingReportInvoice[]) {
  const counts = {
    PAID: 0,
    UNPAID: 0,
    PAST_DUE: 0,
    PENDING_VERIFICATION: 0,
  };
  let billedCents = 0;
  let collectedCents = 0;
  let openCents = 0;
  let pendingVerificationCents = 0;

  for (const invoice of invoices) {
    if (invoice.status === "VOID") continue;
    const cents = amountInCents(invoice.amount);
    billedCents += cents;
    if (invoice.status === "PAID") {
      counts.PAID += 1;
      collectedCents += cents;
    } else {
      openCents += cents;
      if (invoice.status === "PENDING_VERIFICATION") {
        counts.PENDING_VERIFICATION += 1;
        pendingVerificationCents += cents;
      } else {
        counts[invoice.status] += 1;
      }
    }
  }

  return {
    invoiceCount: invoices.filter((invoice) => invoice.status !== "VOID").length,
    billedAmount: amountFromCents(billedCents),
    collectedAmount: amountFromCents(collectedCents),
    openAmount: amountFromCents(openCents),
    pendingVerificationAmount: amountFromCents(pendingVerificationCents),
    collectionRate: billedCents > 0 ? (collectedCents / billedCents) * 100 : 0,
    counts,
  };
}

export function buildBillingCollectionReport(
  invoices: BillingReportInvoice[],
  billingMonth: string,
  asOfDate = new Date()
) {
  if (!isValidBillingMonth(billingMonth)) {
    throw new Error("Billing month must use YYYY-MM format");
  }

  const recentMonths = getRecentBillingMonths(billingMonth);
  const cycleInvoices = invoices.filter(
    (invoice) => invoice.billingMonth === billingMonth
  );
  const cycleSummary = summarizeCycle(cycleInvoices);
  const trend = recentMonths.map((month) => {
    const summary = summarizeCycle(
      invoices.filter((invoice) => invoice.billingMonth === month)
    );
    return {
      billingMonth: month,
      billedAmount: summary.billedAmount,
      collectedAmount: summary.collectedAmount,
      openAmount: summary.openAmount,
      collectionRate: summary.collectionRate,
    };
  });

  const aging = [
    { key: "not-overdue", label: "Not yet overdue", count: 0, amountCents: 0 },
    { key: "1-7-days", label: "1-7 days overdue", count: 0, amountCents: 0 },
    { key: "8-30-days", label: "8-30 days overdue", count: 0, amountCents: 0 },
    { key: "31-plus-days", label: "31+ days overdue", count: 0, amountCents: 0 },
  ];

  for (const invoice of invoices) {
    if (!agingStatuses.includes(invoice.status)) continue;
    const dueDate = new Date(invoice.dueDate);
    if (Number.isNaN(dueDate.getTime())) {
      throw new Error("Invoice due date must be valid");
    }
    const daysOverdue = daysBetweenManilaDates(dueDate, asOfDate);
    const bucketIndex =
      daysOverdue <= 0
        ? 0
        : daysOverdue <= 7
          ? 1
          : daysOverdue <= 30
            ? 2
            : 3;
    aging[bucketIndex].count += 1;
    aging[bucketIndex].amountCents += amountInCents(invoice.amount);
  }

  return {
    billingMonth,
    asOfDate: asOfDate.toISOString(),
    ...cycleSummary,
    aging: aging.map(({ amountCents, ...bucket }) => ({
      ...bucket,
      amount: amountFromCents(amountCents),
    })),
    trend,
  };
}
