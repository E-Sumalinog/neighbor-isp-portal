"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

type NotificationSetup = {
  testMode: boolean;
  emailReady: boolean;
  emailMethod: "GMAIL_SMTP" | "WEBHOOK" | null;
  telegramReady: boolean;
};

function isNotificationSetup(value: unknown): value is NotificationSetup {
  return (
    typeof value === "object" &&
    value !== null &&
    "testMode" in value &&
    typeof value.testMode === "boolean" &&
    "emailReady" in value &&
    typeof value.emailReady === "boolean" &&
    "emailMethod" in value &&
    (value.emailMethod === "GMAIL_SMTP" ||
      value.emailMethod === "WEBHOOK" ||
      value.emailMethod === null) &&
    "telegramReady" in value &&
    typeof value.telegramReady === "boolean"
  );
}

export function NotificationSetupPanel({
  canManage,
  onTested,
}: {
  canManage: boolean;
  onTested: () => void | Promise<void>;
}) {
  const [setup, setSetup] = useState<NotificationSetup | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingChannel, setTestingChannel] = useState<
    "EMAIL" | "TELEGRAM" | null
  >(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadSetup = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications/setup", {
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Failed to load notification setup");
      }
      if (!isNotificationSetup(data)) {
        throw new Error("The notification setup response was invalid");
      }
      setSetup(data);
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Failed to load notification setup"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadSetup();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadSetup]);

  async function sendTest(channel: "EMAIL" | "TELEGRAM") {
    setTestingChannel(channel);
    try {
      const response = await fetch("/api/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `${channel} test failed`);
      }
      toast.success(
        `${channel === "EMAIL" ? "Email" : "Telegram"} sample preview sent.`
      );
      await onTested();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : `${channel} test failed`
      );
    } finally {
      setTestingChannel(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
            Notification setup
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Preview a sample 7-day billing reminder using the configured test
            destinations. No subscriber account is contacted.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSetup()}
          disabled={loading}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Refresh setup
        </button>
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Checking server-side configuration...
        </p>
      ) : loadError ? (
        <p className="mt-4 text-xs text-rose-600 dark:text-rose-300">
          {loadError}
        </p>
      ) : setup ? (
        <>
          <div
            className={`mt-4 rounded-xl border p-3 text-xs leading-5 ${
              setup.testMode
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
            }`}
          >
            {setup.testMode
              ? "Test mode is ON. Billing and payment notifications are redirected to configured test destinations; SMS and generic webhooks are suppressed."
              : "Test mode is OFF. Enable NOTIFICATION_TEST_MODE=true in .env.local before testing to avoid sending to subscribers."}
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <NotificationChannelCard
              title="Email"
              description={
                setup.emailMethod === "GMAIL_SMTP"
                  ? "Gmail SMTP is configured for the static test inbox."
                  : setup.emailMethod === "WEBHOOK"
                    ? "The email webhook is configured for the static test inbox."
                    : "Set the static test email and Gmail SMTP credentials in .env.local."
              }
              ready={setup.testMode && setup.emailReady}
              canManage={canManage}
              busy={testingChannel === "EMAIL"}
              onTest={() => void sendTest("EMAIL")}
            />
            <NotificationChannelCard
              title="Telegram"
              description={
                setup.telegramReady
                  ? "Bot credentials and the static test chat ID are configured."
                  : "Set TELEGRAM_BOT_TOKEN and NOTIFICATION_TEST_TELEGRAM_CHAT_ID. Telegram requires a chat ID, not a phone number."
              }
              ready={setup.testMode && setup.telegramReady}
              canManage={canManage}
              busy={testingChannel === "TELEGRAM"}
              onTest={() => void sendTest("TELEGRAM")}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}

function NotificationChannelCard({
  title,
  description,
  ready,
  canManage,
  busy,
  onTest,
}: {
  title: string;
  description: string;
  ready: boolean;
  canManage: boolean;
  busy: boolean;
  onTest: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            {title}
          </h3>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              ready
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
            }`}
          >
            {ready ? "Ready" : "Needs setup"}
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>
      </div>
      <button
        type="button"
        onClick={onTest}
        disabled={!ready || !canManage || busy}
        className="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Sending..." : "Preview sample"}
      </button>
    </div>
  );
}
