"use client";

import React, { FormEvent, useEffect, useState } from "react";

export type ModalPlanOption = {
  id: string;
  name: string;
  downloadMbps: number;
  uploadMbps: number;
  routerProfile: string;
  monthlyPrice: string;
};

interface AddSubscriberModalProps {
  open: boolean;
  onClose: () => void;
  plans: ModalPlanOption[];
  suggestedAccountNumber: string;
  onCreated: (summary: { fullName: string; accountNumber: string }) => Promise<void> | void;
}

export function AddSubscriberModal({
  open,
  onClose,
  plans,
  suggestedAccountNumber,
  onCreated,
}: AddSubscriberModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [accountNumber, setAccountNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [address, setAddress] = useState("");
  const [pppoeUsername, setPppoeUsername] = useState("");
  const [pppoePassword, setPppoePassword] = useState("changeme123");
  const [routerMac, setRouterMac] = useState("");
  const [planId, setPlanId] = useState("");
  const [billingDay, setBillingDay] = useState("15");
  const [gracePeriodDays, setGracePeriodDays] = useState("7");
  const [createInitialInvoice, setCreateInitialInvoice] = useState(true);
  const [billingMonth, setBillingMonth] = useState("2026-12");
  const [amount, setAmount] = useState("0.00");
  const [dueDate, setDueDate] = useState("2026-12-30");

  useEffect(() => {
    if (!open) return;
    const timeout = window.setTimeout(() => {
      const defaultPlan = plans[0];
      setFormError(null);
      setAccountNumber(suggestedAccountNumber);
      setFullName("");
      setPhone("");
      setEmail("");
      setTelegramChatId("");
      setAddress("");
      setPppoeUsername("");
      setPppoePassword("changeme123");
      setRouterMac("");
      setPlanId(defaultPlan?.id ?? "");
      setAmount(defaultPlan?.monthlyPrice ?? "0.00");
      setBillingDay("15");
      setGracePeriodDays("7");
      setCreateInitialInvoice(true);
      setBillingMonth("2026-12");
      setDueDate("2026-12-30");
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [open, plans, suggestedAccountNumber]);

  if (!open) return null;

  function handlePlanChange(nextPlanId: string) {
    setPlanId(nextPlanId);
    const chosen = plans.find((p) => p.id === nextPlanId);
    if (chosen) {
      setAmount(chosen.monthlyPrice);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (
      !accountNumber.trim() ||
      !fullName.trim() ||
      !pppoeUsername.trim() ||
      !pppoePassword.trim() ||
      !planId
    ) {
      setFormError(
        "Account number, full name, PPPoE username, password, and plan are required."
      );
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountNumber: accountNumber.trim(),
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          telegramChatId: telegramChatId.trim() || null,
          address: address.trim() || null,
          pppoeUsername: pppoeUsername.trim(),
          pppoePassword: pppoePassword.trim(),
          routerMac: routerMac.trim() || null,
          planId,
          billingDay: Number(billingDay) || 15,
          gracePeriodDays: Number(gracePeriodDays) || 7,
          billingMonth: createInitialInvoice ? billingMonth : undefined,
          amount: createInitialInvoice ? amount : undefined,
          dueDate:
            createInitialInvoice && dueDate
              ? `${dueDate}T23:59:59.000Z`
              : undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to create subscriber");
      }

      const createdMeta = {
        fullName: fullName.trim(),
        accountNumber: accountNumber.trim(),
      };
      onClose();
      await onCreated(createdMeta);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Error creating subscriber"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/70 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add PPPoE Subscriber
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Creates subscriber account and queues a CREATE_SECRET job
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {formError && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-rose-700 dark:text-rose-300 font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Account Number *
              </label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Juan Dela Cruz"
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                PPPoE Username *
              </label>
              <input
                type="text"
                value={pppoeUsername}
                onChange={(e) => setPppoeUsername(e.target.value)}
                placeholder="e.g. juan_pppoe"
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                PPPoE Password *
              </label>
              <input
                type="text"
                value={pppoePassword}
                onChange={(e) => setPppoePassword(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Router MAC
              </label>
              <input
                type="text"
                value={routerMac}
                onChange={(e) => setRouterMac(e.target.value)}
                placeholder="Optional device identifier"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xxxxxxxxx"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="subscriber@example.com"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Telegram Chat ID
              </label>
              <input
                type="text"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="Optional notification chat"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Plan &amp; Profile *
              </label>
              <select
                value={planId}
                onChange={(e) => handlePlanChange(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.routerProfile})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Billing Day (1–31)
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={billingDay}
                onChange={(e) => setBillingDay(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Grace Period (Days)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={gracePeriodDays}
                onChange={(e) => setGracePeriodDays(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Service Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, Sitio / Barangay"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3">
            <label className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={createInitialInvoice}
                onChange={(e) => setCreateInitialInvoice(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Create initial invoice for subscriber</span>
            </label>

            {createInitialInvoice && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Billing Month
                  </label>
                  <input
                    type="text"
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(e.target.value)}
                    placeholder="2026-12"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Amount (₱)
                  </label>
                  <input
                    type="text"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition cursor-pointer shadow-2xs"
            >
              {submitting ? "Creating..." : "Create Subscriber"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}