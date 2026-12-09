"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { SidebarShell, NavSection } from "@/components/SidebarShell";
import { AddSubscriberModal, ModalPlanOption } from "@/components/AddSubscriberModal";
import {
  EditSubscriberModal,
  EditableSubscriber,
} from "@/components/EditSubscriberModal";

type InvoiceItem = {
  id: string;
  invoiceNumber: string;
  billingMonth: string;
  amount: string;
  dueDate: string;
  status: "UNPAID" | "PAST_DUE" | "PENDING_VERIFICATION" | "PAID" | "VOID";
  paymentMethod?: string | null;
  referenceNo?: string | null;
  paidAt: string | null;
  reminder7dSent: boolean;
  dueTodaySent: boolean;
  cutoffNoticeSent: boolean;
};

type LedgerInvoiceItem = InvoiceItem & {
  client: {
    id: string;
    accountNumber: string;
    fullName: string;
    pppoeUsername: string;
    status: string;
  };
};

type SubscriberItem = EditableSubscriber & {
  address: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
  invoices: InvoiceItem[];
};

type RouterJobItem = {
  id: string;
  action: "PROVISION_PPPOE" | "SUSPEND_CLIENT" | "RESTORE_CLIENT" | "UPDATE_SPEED";
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  attempts: number;
  errorMessage: string | null;
  createdAt: string;
  processedAt: string | null;
  client: {
    id: string;
    accountNumber: string;
    fullName: string;
    pppoeUsername: string;
    status: string;
    plan: {
      name: string;
      routerProfile: string;
    };
  };
};

type WanLinkItem = {
  id: string;
  interfaceName?: string;
  name?: string;
  ispName: string | null;
  isUp: boolean;
  latencyMs: number | null;
  rxMbps: string | number | null;
  txMbps: string | number | null;
  checkedAt: string;
};

type SessionItem = {
  id: string;
  accountNumber: string;
  fullName: string;
  pppoeUsername: string;
  status: string;
  isOnline: boolean;
  lastSeenAt: string | null;
  plan: {
    name: string;
    routerProfile: string;
    downloadMbps: number;
    uploadMbps: number;
  };
};

function getNextAccountNumber(subscribers: SubscriberItem[]): string {
  let maxNum = 0;
  for (const sub of subscribers) {
    const match = sub.accountNumber.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  return `NISP-${String(maxNum + 1).padStart(3, "0")}`;
}

export default function IspPortalPage() {
  const [section, setSection] = useState<NavSection>("subscribers");
  const [subscribers, setSubscribers] = useState<SubscriberItem[]>([]);
  const [plans, setPlans] = useState<ModalPlanOption[]>([]);
  const [invoices, setInvoices] = useState<LedgerInvoiceItem[]>([]);
  const [jobs, setJobs] = useState<RouterJobItem[]>([]);
  const [pendingJobsCount, setPendingJobsCount] = useState(0);
  const [jobStatusFilter, setJobStatusFilter] = useState<string>("ALL");
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [queueingSubId, setQueueingSubId] = useState<string | null>(null);

  const [wanLinks, setWanLinks] = useState<WanLinkItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);

  // Billing Automation & Manual Invoice State
  const [billingMonth, setBillingMonth] = useState("2026-12");
  const [runningCron, setRunningCron] = useState(false);
  const [newInvClientId, setNewInvClientId] = useState("");
  const [newInvAmount, setNewInvAmount] = useState("0.00");
  const [newInvDueDate, setNewInvDueDate] = useState("2026-12-30");
  const [creatingInvoice, setCreatingInvoice] = useState(false);

  // Plans CRUD State
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState("");
  const [planProfile, setPlanProfile] = useState("default");
  const [planDown, setPlanDown] = useState("10");
  const [planUp, setPlanUp] = useState("10");
  const [planPrice, setPlanPrice] = useState("799.00");
  const [savingPlan, setSavingPlan] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PAID" | "UNPAID">("ALL");
  const [profileFilter, setProfileFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingSubscriber, setEditingSubscriber] =
    useState<SubscriberItem | null>(null);

  async function loadData() {
    try {
      setError(null);
      const [subsRes, plansRes, jobsRes, wanRes, invRes] = await Promise.all([
        fetch("/api/subscribers", { cache: "no-store" }),
        fetch("/api/plans", { cache: "no-store" }),
        fetch("/api/router-jobs", { cache: "no-store" }),
        fetch("/api/wan", { cache: "no-store" }),
        fetch("/api/invoices", { cache: "no-store" }),
      ]);

      if (!subsRes.ok) throw new Error("Failed to load subscribers");
      const subsData = await subsRes.json();
      const loadedSubs: SubscriberItem[] = subsData.subscribers ?? [];
      setSubscribers(loadedSubs);
      if (loadedSubs.length > 0 && !newInvClientId) {
        setNewInvClientId(loadedSubs[0].id);
        setNewInvAmount(loadedSubs[0].plan.monthlyPrice);
      }

      if (plansRes.ok) {
        const plansData = await plansRes.json();
        setPlans(plansData.plans ?? []);
      }

      if (jobsRes.ok) {
        const jobsData = await jobsRes.json();
        setJobs(jobsData.jobs ?? []);
        setPendingJobsCount(jobsData.pendingCount ?? 0);
      }

      if (wanRes.ok) {
        const wanData = await wanRes.json();
        setWanLinks(wanData.wanLinks ?? []);
        setSessions(wanData.sessions ?? []);
      }

      if (invRes.ok) {
        const invData = await invRes.json();
        setInvoices(invData.invoices ?? []);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error loading data";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleMarkPaid(invoiceId: string) {
    try {
      setPayingId(invoiceId);
      const res = await fetch(`/api/invoices/${invoiceId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod: "MANUAL" }),
      });
      if (!res.ok) throw new Error("Failed to mark invoice as paid");
      const data = await res.json().catch(() => ({}));
      toast.success(
        data.restoreJob
          ? "Invoice marked as PAID and RESTORE_CLIENT job queued."
          : "Invoice marked as PAID."
      );
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Payment update failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setPayingId(null);
    }
  }

  async function handleRunBillingAction(mode: "generate_invoices" | "run_cutoff") {
    try {
      setRunningCron(true);
      const res = await fetch("/api/cron/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          billingMonth,
          amount: newInvAmount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Billing action failed");
      }

      if (mode === "generate_invoices") {
        toast.success(
          `Generated ${data.createdInvoices ?? 0} invoice(s) for ${billingMonth}.`
        );
      } else {
        toast.success(
          `Cutoff complete: ${data.markedPastDue ?? 0} past due, ${data.queuedSuspendJobs ?? 0} suspend job(s) queued.`
        );
      }
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Billing action failed");
    } finally {
      setRunningCron(false);
    }
  }

  async function handleCreateManualInvoice(e: FormEvent) {
    e.preventDefault();
    if (!newInvClientId || !newInvDueDate) return;

    try {
      setCreatingInvoice(true);
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: newInvClientId,
          billingMonth,
          amount: newInvAmount,
          dueDate: `${newInvDueDate}T23:59:59.000Z`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to create invoice");
      }
      toast.success(`Created invoice ${data.invoice?.invoiceNumber ?? ""}.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error creating invoice");
    } finally {
      setCreatingInvoice(false);
    }
  }

  function startEditPlan(plan: ModalPlanOption) {
    setEditingPlanId(plan.id);
    setPlanName(plan.name);
    setPlanProfile(plan.routerProfile);
    setPlanDown(String(plan.downloadMbps));
    setPlanUp(String(plan.uploadMbps));
    setPlanPrice(plan.monthlyPrice);
  }

  function resetPlanForm() {
    setEditingPlanId(null);
    setPlanName("");
    setPlanProfile("default");
    setPlanDown("10");
    setPlanUp("10");
    setPlanPrice("799.00");
  }

  async function handleSavePlan(e: FormEvent) {
    e.preventDefault();
    if (!planName.trim() || !planProfile.trim()) return;

    try {
      setSavingPlan(true);
      const endpoint = editingPlanId ? `/api/plans/${editingPlanId}` : "/api/plans";
      const method = editingPlanId ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: planName.trim(),
          routerProfile: planProfile.trim(),
          downloadMbps: Number(planDown) || 0,
          uploadMbps: Number(planUp) || 0,
          monthlyPrice: planPrice.trim() || "0.00",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to save plan");
      }

      toast.success(
        editingPlanId
          ? `Updated plan "${planName.trim()}".`
          : `Created plan "${planName.trim()}".`
      );
      resetPlanForm();
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error saving plan");
    } finally {
      setSavingPlan(false);
    }
  }

  async function handleDeletePlan(plan: ModalPlanOption) {
    toast(`Delete plan "${plan.name}" (${plan.routerProfile})?`, {
      description: "Plans assigned to subscribers cannot be deleted.",
      action: {
        label: "Confirm Delete",
        onClick: () => {
          void (async () => {
            try {
              const res = await fetch(`/api/plans/${plan.id}`, {
                method: "DELETE",
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                throw new Error(data.error || "Failed to delete plan");
              }
              toast.success(`Deleted plan "${plan.name}".`);
              await loadData();
            } catch (err) {
              toast.error(
                err instanceof Error ? err.message : "Failed to delete plan"
              );
            }
          })();
        },
      },
    });
  }

  async function handleQueueRouterAction(
    sub: SubscriberItem,
    action: "SUSPEND_CLIENT" | "RESTORE_CLIENT"
  ) {
    try {
      setQueueingSubId(sub.id);
      const res = await fetch("/api/router-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: sub.id, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to queue router job");
      }
      toast.success(`Queued ${action} for ${sub.pppoeUsername}.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Router job failed");
    } finally {
      setQueueingSubId(null);
    }
  }

  async function handleRetryJob(jobId: string) {
    try {
      setRetryingJobId(jobId);
      const res = await fetch("/api/router-jobs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to retry job");
      }
      toast.success("Router job requeued as PENDING.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setRetryingJobId(null);
    }
  }

  async function performDeleteSubscriber(sub: SubscriberItem) {
    try {
      setDeletingId(sub.id);
      const res = await fetch(`/api/subscribers/${sub.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete subscriber");
      }
      toast.success(`Deleted ${sub.fullName} (${sub.accountNumber}).`);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Error deleting subscriber"
      );
    } finally {
      setDeletingId(null);
    }
  }

  function handleDeleteSubscriber(sub: SubscriberItem) {
    toast(
      `Delete ${sub.fullName} (${sub.accountNumber}) and its invoices/jobs?`,
      {
        description: "Click Confirm Delete to permanently remove this record.",
        action: {
          label: "Confirm Delete",
          onClick: () => {
            void performDeleteSubscriber(sub);
          },
        },
      }
    );
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("ALL");
    setProfileFilter("ALL");
  }

  const profiles = Array.from(
    new Set(subscribers.map((s) => s.plan.routerProfile).filter(Boolean))
  );

  const hasActiveFilters =
    search.trim() !== "" || statusFilter !== "ALL" || profileFilter !== "ALL";

  const filtered = subscribers.filter((s) => {
    const latest = s.invoices[0];
    const isPaid = latest?.status === "PAID";

    if (statusFilter === "PAID" && !isPaid) return false;
    if (statusFilter === "UNPAID" && isPaid) return false;
    if (profileFilter !== "ALL" && s.plan.routerProfile !== profileFilter) {
      return false;
    }

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.accountNumber.toLowerCase().includes(q) ||
      s.pppoeUsername.toLowerCase().includes(q) ||
      (s.phone ?? "").includes(q)
    );
  });

  const filteredJobs =
    jobStatusFilter === "ALL"
      ? jobs
      : jobs.filter((j) => j.status === jobStatusFilter);

  const totalCount = subscribers.length;
  const unpaidCount = subscribers.filter((s) =>
    s.invoices.some((inv) => inv.status !== "PAID" && inv.status !== "VOID")
  ).length;
  const paidCount = totalCount - unpaidCount;
  const paidRate =
    totalCount > 0 ? ((paidCount / totalCount) * 100).toFixed(1) : "0.0";

  const onlineSessionsCount = sessions.filter((s) => s.isOnline).length;

  const showStats = section === "dashboard";
  const showSubscriberTable =
    section === "dashboard" || section === "subscribers";

  return (
    <SidebarShell
      activeSection={section}
      onSelectSection={setSection}
      unpaidCount={unpaidCount}
      pendingJobsCount={pendingJobsCount}
      onRefresh={loadData}
    >
      <div className="space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-600 dark:text-rose-300 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {showStats && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-l-4 border-l-emerald-500 p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Paid Accounts</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                    {paidRate}%
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {paidCount}
                  </span>
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded-full">
                    Settled
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-l-4 border-l-rose-500 p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Unpaid Invoices</span>
                  <span className="text-rose-700 dark:text-rose-400 font-semibold tabular-nums">
                    {totalCount > 0
                      ? ((unpaidCount / totalCount) * 100).toFixed(1)
                      : "0.0"}
                    %
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {unpaidCount}
                  </span>
                  <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 rounded-full">
                    Open balance
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-l-4 border-l-blue-500 p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Total Subscribers</span>
                  <span className="text-slate-400 dark:text-slate-500 text-[11px]">
                    PPPoE
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {totalCount}
                  </span>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                    Active roster
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Collection Progress
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {paidCount} of {totalCount} accounts settled ({paidRate}%)
                  </p>
                </div>
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 px-2.5 py-1 rounded-full tabular-nums">
                  {paidRate}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-300"
                  style={{ width: `${paidRate}%` }}
                />
              </div>
            </div>
          </>
        )}

        {showSubscriberTable && (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200/70 dark:border-slate-800 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 w-fit">
                    {(
                      [
                        { key: "ALL", label: `All (${totalCount})` },
                        { key: "PAID", label: `Paid (${paidCount})` },
                        { key: "UNPAID", label: `Unpaid (${unpaidCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key)}
                        className={`px-3 py-1 rounded-md text-xs font-medium transition cursor-pointer tabular-nums ${
                          statusFilter === tab.key
                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Reset filters
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums hidden xl:inline">
                    Showing {filtered.length} of {totalCount}
                  </span>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, PPPoE, account, phone..."
                    className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition cursor-pointer shadow-2xs shrink-0"
                  >
                    + Add Subscriber
                  </button>
                </div>
              </div>

              {profiles.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-400 dark:text-slate-500 mr-1">
                    Profile:
                  </span>
                  <button
                    type="button"
                    onClick={() => setProfileFilter("ALL")}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      profileFilter === "ALL"
                        ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-500/30"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                  >
                    All
                  </button>
                  {profiles.map((prof) => (
                    <button
                      key={prof}
                      type="button"
                      onClick={() => setProfileFilter(prof)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                        profileFilter === prof
                          ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-500/30"
                          : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {prof}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                  <tr>
                    <th className="py-3 px-4">Billing</th>
                    <th className="py-3 px-4">Subscriber</th>
                    <th className="py-3 px-4">PPPoE User</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Profile</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Account</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-10 px-4 text-center text-slate-400 dark:text-slate-500"
                      >
                        Loading subscribers...
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-10 px-4 text-center text-slate-400 dark:text-slate-500"
                      >
                        No matching subscribers found.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((sub) => {
                      const latest = sub.invoices[0];
                      const isPaid = latest?.status === "PAID";

                      return (
                        <tr
                          key={sub.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-medium text-[11px] border ${
                                isPaid
                                  ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30"
                                  : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-500/30"
                              }`}
                            >
                              {latest?.status ?? "NO INVOICE"}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {sub.fullName}
                            </div>
                            <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                              {sub.accountNumber}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                            {sub.pppoeUsername}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums">
                            {sub.phone ?? "—"}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[11px] border border-slate-200/60 dark:border-slate-700">
                              {sub.plan.routerProfile}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums">
                            {latest
                              ? new Date(latest.dueDate).toLocaleDateString(
                                  "en-US",
                                  {
                                    month: "short",
                                    day: "2-digit",
                                    year: "numeric",
                                  }
                                )
                              : "—"}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${
                                sub.status === "ACTIVE"
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : sub.status === "SUSPENDED"
                                    ? "text-rose-700 dark:text-rose-400"
                                    : "text-amber-700 dark:text-amber-400"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  sub.status === "ACTIVE"
                                    ? "bg-emerald-500"
                                    : sub.status === "SUSPENDED"
                                      ? "bg-rose-500"
                                      : "bg-amber-500"
                                }`}
                              />
                              {sub.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {latest && !isPaid && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkPaid(latest.id)}
                                  disabled={payingId === latest.id}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition cursor-pointer"
                                >
                                  {payingId === latest.id
                                    ? "Saving..."
                                    : "Mark Paid"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleQueueRouterAction(
                                    sub,
                                    sub.status === "SUSPENDED"
                                      ? "RESTORE_CLIENT"
                                      : "SUSPEND_CLIENT"
                                  )
                                }
                                disabled={queueingSubId === sub.id}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 font-medium transition cursor-pointer"
                              >
                                {queueingSubId === sub.id
                                  ? "..."
                                  : sub.status === "SUSPENDED"
                                    ? "Restore"
                                    : "Suspend"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSubscriber(sub)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium transition cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSubscriber(sub)}
                                disabled={deletingId === sub.id}
                                className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 disabled:opacity-50 text-rose-700 dark:text-rose-300 font-medium transition cursor-pointer"
                              >
                                {deletingId === sub.id ? "..." : "Delete"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === "invoices" && (
          <div className="space-y-5">
            {/* Billing Cycle & Cron Controls */}
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Billing Automation &amp; Cycle Controls
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Generate monthly invoices or run grace-period cutoff to queue SUSPEND_CLIENT jobs
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="text"
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(e.target.value)}
                    placeholder="2026-12"
                    className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={runningCron}
                    onClick={() => handleRunBillingAction("generate_invoices")}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition cursor-pointer"
                  >
                    {runningCron ? "Running..." : "Generate Monthly Invoices"}
                  </button>
                  <button
                    type="button"
                    disabled={runningCron}
                    onClick={() => handleRunBillingAction("run_cutoff")}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 disabled:opacity-50 text-rose-700 dark:text-rose-300 font-medium transition cursor-pointer"
                  >
                    Run Grace Cutoff
                  </button>
                </div>
              </div>

              {/* Manual Invoice Form */}
              <form
                onSubmit={handleCreateManualInvoice}
                className="pt-3 border-t border-slate-200/70 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
              >
                <select
                  value={newInvClientId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setNewInvClientId(id);
                    const found = subscribers.find((s) => s.id === id);
                    if (found) setNewInvAmount(found.plan.monthlyPrice);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-slate-900 dark:text-white"
                >
                  {subscribers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.accountNumber} · {s.fullName}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={newInvAmount}
                  onChange={(e) => setNewInvAmount(e.target.value)}
                  placeholder="Amount (₱)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-slate-900 dark:text-white tabular-nums"
                />

                <input
                  type="date"
                  value={newInvDueDate}
                  onChange={(e) => setNewInvDueDate(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-slate-900 dark:text-white tabular-nums"
                />

                <button
                  type="submit"
                  disabled={creatingInvoice}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-50 text-white font-medium transition cursor-pointer"
                >
                  {creatingInvoice ? "Creating..." : "+ Manual Invoice"}
                </button>
              </form>
            </div>

            {/* Invoices Ledger Table */}
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                    <tr>
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Subscriber</th>
                      <th className="py-3 px-4">Cycle</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {invoices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 px-4 text-center text-slate-400 dark:text-slate-500"
                        >
                          No invoices found.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((inv) => {
                        const isPaid = inv.status === "PAID";
                        return (
                          <tr
                            key={inv.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900 dark:text-white">
                                {inv.client.fullName}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {inv.client.accountNumber} ·{" "}
                                {inv.client.pppoeUsername}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                              {inv.billingMonth}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white tabular-nums">
                              ₱{inv.amount}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums">
                              {new Date(inv.dueDate).toLocaleDateString("en-US", {
                                month: "short",
                                day: "2-digit",
                                year: "numeric",
                              })}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  isPaid
                                    ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                }`}
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              {!isPaid ? (
                                <button
                                  type="button"
                                  onClick={() => handleMarkPaid(inv.id)}
                                  disabled={payingId === inv.id}
                                  className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition cursor-pointer"
                                >
                                  {payingId === inv.id ? "Saving..." : "Mark Paid"}
                                </button>
                              ) : (
                                <span className="text-slate-400">Settled</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {section === "router" && (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 w-fit">
                {(["ALL", "PENDING", "RUNNING", "COMPLETED", "FAILED"] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setJobStatusFilter(st)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                        jobStatusFilter === st
                          ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>

              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {pendingJobsCount} active/pending in queue
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                  <tr>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Subscriber</th>
                    <th className="py-3 px-4">PPPoE User</th>
                    <th className="py-3 px-4">Attempts</th>
                    <th className="py-3 px-4">Error / Details</th>
                    <th className="py-3 px-4 text-right">Retry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredJobs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 px-4 text-center text-slate-400 dark:text-slate-500"
                      >
                        No router jobs in this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredJobs.map((job) => (
                      <tr
                        key={job.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              job.status === "COMPLETED"
                                ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : job.status === "FAILED"
                                  ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                  : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {job.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-medium text-slate-900 dark:text-white">
                          {job.action}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {job.client.fullName}{" "}
                          <span className="font-mono text-[11px] text-slate-400">
                            ({job.client.accountNumber})
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                          {job.client.pppoeUsername}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-400">
                          {job.attempts}
                        </td>
                        <td className="py-3 px-4 text-rose-600 dark:text-rose-400 max-w-xs truncate">
                          {job.errorMessage ?? "—"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {job.status === "FAILED" ? (
                            <button
                              type="button"
                              onClick={() => handleRetryJob(job.id)}
                              disabled={retryingJobId === job.id}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition cursor-pointer"
                            >
                              {retryingJobId === job.id ? "..." : "Retry"}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === "traffic" && (
          <div className="space-y-5">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  WAN Uplinks
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {onlineSessionsCount} of {sessions.length} PPPoE sessions online
                </span>
              </div>

              {wanLinks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No WAN telemetry rows reported yet. Once{" "}
                  <code className="font-mono text-slate-700 dark:text-slate-200">
                    mikrotik-worker
                  </code>{" "}
                  upserts <code className="font-mono">WanStatus</code>, uplink
                  latency and throughput appear here.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {wanLinks.map((wan) => (
                    <div
                      key={wan.id}
                      className="rounded-lg bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-4 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                          {wan.interfaceName ?? wan.name ?? "WAN"}{" "}
                          {wan.ispName ? `· ${wan.ispName}` : ""}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          Latency: {wan.latencyMs ?? "—"} ms · RX:{" "}
                          {wan.rxMbps ?? "0"} Mbps · TX: {wan.txMbps ?? "0"}{" "}
                          Mbps
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          wan.isUp
                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {wan.isUp ? "UP" : "DOWN"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-200/70 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                PPPoE Session Presence
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                    <tr>
                      <th className="py-3 px-4">Session</th>
                      <th className="py-3 px-4">PPPoE User</th>
                      <th className="py-3 px-4">Subscriber</th>
                      <th className="py-3 px-4">Profile</th>
                      <th className="py-3 px-4">Last Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {sessions.map((ses) => (
                      <tr key={ses.id}>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              ses.isOnline
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-slate-400"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                ses.isOnline ? "bg-emerald-500" : "bg-slate-300"
                              }`}
                            />
                            {ses.isOnline ? "ONLINE" : "OFFLINE"}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                          {ses.pppoeUsername}
                        </td>
                        <td className="py-3 px-4 text-slate-900 dark:text-white">
                          {ses.fullName}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                          {ses.plan.routerProfile}
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 tabular-nums">
                          {ses.lastSeenAt
                            ? new Date(ses.lastSeenAt).toLocaleString("en-US")
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {section === "plans" && (
          <div className="space-y-5">
            <form
              onSubmit={handleSavePlan}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {editingPlanId ? "Edit Plan & Profile" : "Add Plan & MikroTik Profile"}
                </h2>
                {editingPlanId && (
                  <button
                    type="button"
                    onClick={resetPlanForm}
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Plan name (e.g. 15 Mbps)"
                  required
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={planProfile}
                  onChange={(e) => setPlanProfile(e.target.value)}
                  placeholder="RouterOS profile"
                  required
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-mono"
                />
                <input
                  type="number"
                  value={planDown}
                  onChange={(e) => setPlanDown(e.target.value)}
                  placeholder="Down Mbps"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white tabular-nums"
                />
                <input
                  type="number"
                  value={planUp}
                  onChange={(e) => setPlanUp(e.target.value)}
                  placeholder="Up Mbps"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white tabular-nums"
                />
                <input
                  type="text"
                  value={planPrice}
                  onChange={(e) => setPlanPrice(e.target.value)}
                  placeholder="Monthly Price (₱)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition cursor-pointer"
                >
                  {savingPlan
                    ? "Saving..."
                    : editingPlanId
                      ? "Update Plan"
                      : "Add Plan"}
                </button>
              </div>
            </form>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Active Plans &amp; MikroTik Profiles
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    className="rounded-lg bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {plan.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Profile:{" "}
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {plan.routerProfile}
                        </span>{" "}
                        · {plan.downloadMbps}/{plan.uploadMbps} Mbps ·{" "}
                        <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                          ₱{plan.monthlyPrice}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditPlan(plan)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlan(plan)}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <AddSubscriberModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        plans={plans}
        suggestedAccountNumber={getNextAccountNumber(subscribers)}
        onCreated={async (created) => {
          toast.success(
            `Added ${created.fullName} (${created.accountNumber}) and queued PROVISION_PPPOE job.`
          );
          await loadData();
        }}
      />

      <EditSubscriberModal
        subscriber={editingSubscriber}
        onClose={() => setEditingSubscriber(null)}
        plans={plans}
        onSaved={async (saved) => {
          toast.success(
            saved.planChanged
              ? `Updated ${saved.fullName} and queued UPDATE_SPEED job.`
              : `Updated ${saved.fullName}.`
          );
          await loadData();
        }}
      />
    </SidebarShell>
  );
}