"use client";

import { useEffect, useState } from "react";
import { currentManilaBillingMonth } from "@/lib/billing";

type BillingReport = {
  billingMonth: string;
  asOfDate: string;
  invoiceCount: number;
  billedAmount: number;
  collectedAmount: number;
  openAmount: number;
  pendingVerificationAmount: number;
  collectionRate: number;
  counts: {
    PAID: number;
    UNPAID: number;
    PAST_DUE: number;
    PENDING_VERIFICATION: number;
  };
  aging: {
    key: string;
    label: string;
    count: number;
    amount: number;
  }[];
  trend: {
    billingMonth: string;
    billedAmount: number;
    collectedAmount: number;
    openAmount: number;
    collectionRate: number;
  }[];
};

function isBillingReport(value: unknown): value is BillingReport {
  if (!isRecord(value)) return false;
  const counts = value.counts;
  return (
    typeof value.billingMonth === "string" &&
    typeof value.asOfDate === "string" &&
    typeof value.invoiceCount === "number" &&
    typeof value.billedAmount === "number" &&
    typeof value.collectedAmount === "number" &&
    typeof value.openAmount === "number" &&
    typeof value.pendingVerificationAmount === "number" &&
    typeof value.collectionRate === "number" &&
    isRecord(counts) &&
    typeof counts.PAID === "number" &&
    typeof counts.UNPAID === "number" &&
    typeof counts.PAST_DUE === "number" &&
    typeof counts.PENDING_VERIFICATION === "number" &&
    Array.isArray(value.aging) &&
    value.aging.every(isAgingBucket) &&
    Array.isArray(value.trend) &&
    value.trend.every(isTrendCycle)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAgingBucket(value: unknown): value is BillingReport["aging"][number] {
  if (!isRecord(value)) return false;
  return (
    typeof value.key === "string" &&
    typeof value.label === "string" &&
    typeof value.count === "number" &&
    typeof value.amount === "number"
  );
}

function isTrendCycle(value: unknown): value is BillingReport["trend"][number] {
  if (!isRecord(value)) return false;
  return (
    typeof value.billingMonth === "string" &&
    typeof value.billedAmount === "number" &&
    typeof value.collectedAmount === "number" &&
    typeof value.openAmount === "number" &&
    typeof value.collectionRate === "number"
  );
}

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});

export function BillingReportsPanel() {
  const [billingMonth, setBillingMonth] = useState(currentManilaBillingMonth);
  const [report, setReport] = useState<BillingReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadReport = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/reports/billing?month=${encodeURIComponent(billingMonth)}`,
          { cache: "no-store" }
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || "Failed to load billing report");
        }
        if (!isBillingReport(data.report)) {
          throw new Error("The billing report response was invalid");
        }
        if (active) setReport(data.report);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Failed to load billing report"
          );
          setReport(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadReport();
    return () => {
      active = false;
    };
  }, [billingMonth]);

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
            Billing &amp; collection reports
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cycle totals, collection performance, and outstanding invoice aging.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="billing-report-month"
            className="text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Billing cycle
          </label>
          <input
            id="billing-report-month"
            type="month"
            value={billingMonth}
            onChange={(event) => setBillingMonth(event.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <a
            href="/api/invoices/export"
            download
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Export invoice ledger
          </a>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Loading billing report...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
        >
          {error}
        </div>
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="Billed this cycle"
              value={currency.format(report.billedAmount)}
              detail={`${report.invoiceCount} non-void invoice(s)`}
              color="blue"
            />
            <SummaryCard
              label="Collected this cycle"
              value={currency.format(report.collectedAmount)}
              detail={`${report.counts.PAID} paid invoice(s)`}
              color="emerald"
            />
            <SummaryCard
              label="Open balance"
              value={currency.format(report.openAmount)}
              detail={`${report.counts.UNPAID + report.counts.PAST_DUE + report.counts.PENDING_VERIFICATION} invoice(s), including payment reviews`}
              color="amber"
            />
            <SummaryCard
              label="Collection rate"
              value={`${report.collectionRate.toFixed(1)}%`}
              detail={`${currency.format(report.pendingVerificationAmount)} pending verification`}
              color="violet"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-200/70 p-5 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Six-cycle collection trend
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Collected amount compared with invoices issued in each cycle.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950/70 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Cycle</th>
                      <th className="px-5 py-3 text-right font-medium">Billed</th>
                      <th className="px-5 py-3 text-right font-medium">Collected</th>
                      <th className="px-5 py-3 text-right font-medium">Open</th>
                      <th className="px-5 py-3 text-right font-medium">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.trend.map((cycle) => (
                      <tr key={cycle.billingMonth}>
                        <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-200">
                          {cycle.billingMonth}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {currency.format(cycle.billedAmount)}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-emerald-700 dark:text-emerald-300">
                          {currency.format(cycle.collectedAmount)}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-amber-700 dark:text-amber-300">
                          {currency.format(cycle.openAmount)}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {cycle.collectionRate.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Receivables aging
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Unpaid and past-due invoices as of{" "}
                    {new Intl.DateTimeFormat("en-PH", {
                      timeZone: "Asia/Manila",
                      dateStyle: "medium",
                    }).format(new Date(report.asOfDate))}
                    .
                  </p>
                </div>
              </div>
              <div className="mt-5 space-y-3">
                {report.aging.map((bucket) => (
                  <div
                    key={bucket.key}
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div>
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {bucket.label}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {bucket.count} invoice(s)
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                      {currency.format(bucket.amount)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  color,
}: {
  label: string;
  value: string;
  detail: string;
  color: "blue" | "emerald" | "amber" | "violet";
}) {
  const colors = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    emerald:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    amber:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    violet:
      "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className="mt-2 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
            {value}
          </p>
        </div>
        <span className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${colors[color]}`}>
          {label === "Collection rate" ? "RATE" : "PHP"}
        </span>
      </div>
      <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
        {detail}
      </p>
    </div>
  );
}
