"use client";

import React, { FormEvent, useEffect, useState } from "react";
import { ModalPlanOption } from "@/components/AddSubscriberModal";

export type EditableSubscriber = {
  id: string;
  accountNumber: string;
  fullName: string;
  phone: string | null;
  email?: string | null;
  telegramChatId?: string | null;
  address?: string | null;
  pppoeUsername: string;
  pppoePassword: string;
  routerMac?: string | null;
  billingDay: number;
  gracePeriodDays: number;
  status: "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "TERMINATED";
  planId?: string;
  plan: ModalPlanOption;
};

interface EditSubscriberModalProps {
  subscriber: EditableSubscriber | null;
  onClose: () => void;
  plans: ModalPlanOption[];
  onSaved: (info: { fullName: string; planChanged: boolean }) => Promise<void> | void;
}

export function EditSubscriberModal({
  subscriber,
  onClose,
  plans,
  onSaved,
}: EditSubscriberModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [address, setAddress] = useState("");
  const [pppoeUsername, setPppoeUsername] = useState("");
  const [pppoePassword, setPppoePassword] = useState("");
  const [routerMac, setRouterMac] = useState("");
  const [planId, setPlanId] = useState("");
  const [status, setStatus] = useState<EditableSubscriber["status"]>("ACTIVE");
  const [billingDay, setBillingDay] = useState("15");
  const [gracePeriodDays, setGracePeriodDays] = useState("7");

  useEffect(() => {
    if (!subscriber) return;
    const timeout = window.setTimeout(() => {
      setFormError(null);
      setFullName(subscriber.fullName);
      setPhone(subscriber.phone ?? "");
      setEmail(subscriber.email ?? "");
      setTelegramChatId(subscriber.telegramChatId ?? "");
      setAddress(subscriber.address ?? "");
      setPppoeUsername(subscriber.pppoeUsername);
      setPppoePassword(subscriber.pppoePassword);
      setRouterMac(subscriber.routerMac ?? "");
      setPlanId(subscriber.plan.id);
      setStatus(subscriber.status);
      setBillingDay(String(subscriber.billingDay));
      setGracePeriodDays(String(subscriber.gracePeriodDays));
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [subscriber]);

  if (!subscriber) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!subscriber) return;
    setFormError(null);

    if (!fullName.trim() || !pppoeUsername.trim() || !pppoePassword.trim() || !planId) {
      setFormError("Full name, PPPoE username, password, and plan are required.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`/api/subscribers/${subscriber.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          telegramChatId: telegramChatId.trim() || null,
          address: address.trim() || null,
          pppoeUsername: pppoeUsername.trim(),
          pppoePassword: pppoePassword.trim(),
          routerMac: routerMac.trim() || null,
          planId,
          status,
          billingDay: Number(billingDay) || 15,
          gracePeriodDays: Number(gracePeriodDays) || 7,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update subscriber");
      }

      const name = fullName.trim();
      const changedPlan = Boolean(data.planChanged);
      onClose();
      await onSaved({ fullName: name, planChanged: changedPlan });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Error updating subscriber"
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
              Edit Subscriber · {subscriber.accountNumber}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Changing the plan queues an UPDATE_SPEED job for RouterOS
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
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
                Full Name *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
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
                PPPoE Username *
              </label>
              <input
                type="text"
                value={pppoeUsername}
                onChange={(e) => setPppoeUsername(e.target.value)}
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
                Plan &amp; Profile *
              </label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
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
                Account Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as EditableSubscriber["status"])
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="PAST_DUE">PAST_DUE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="TERMINATED">TERMINATED</option>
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
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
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
              {submitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}