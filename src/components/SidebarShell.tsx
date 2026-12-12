"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type NavSection =
  | "dashboard"
  | "subscribers"
  | "invoices"
  | "reports"
  | "traffic"
  | "plans"
  | "router"
  | "audit"
  | "notifications";

interface NavGroup {
  heading?: string;
  items: { id: NavSection; label: string; badge?: number }[];
}

interface SidebarShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  unpaidCount: number;
  pendingJobsCount: number;
  databaseHealthy: boolean;
  currentUser: {
    username: string;
    role: "PLATFORM_OWNER" | "ADMIN" | "VIEWER";
  } | null;
  onRefresh: () => void;
  children: React.ReactNode;
}

const THEME_STORAGE_KEY = "isp-portal-theme";

function SunIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function MoonIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function RefreshIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </svg>
  );
}

export function SidebarShell({
  activeSection,
  onSelectSection,
  unpaidCount,
  pendingJobsCount,
  databaseHealthy,
  currentUser,
  onRefresh,
  children,
}: SidebarShellProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      const isDark = saved === "dark";
      setDarkMode(isDark);
      document.documentElement.classList.toggle("dark", isDark);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  function toggleDarkMode() {
    const next = !darkMode;
    setDarkMode(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = next ? "dark" : "light";
  }

  const groups: NavGroup[] = [
    {
      items: [{ id: "dashboard", label: "Overview" }],
    },
    {
      heading: "Operations",
      items: [
        { id: "subscribers", label: "Subscribers" },
        {
          id: "invoices",
          label: "Invoices & Billing",
          badge: unpaidCount > 0 ? unpaidCount : undefined,
        },
        { id: "reports", label: "Billing Reports" },
        { id: "traffic", label: "Live Traffic & WAN" },
      ],
    },
    {
      heading: "System",
      items: [
        {
          id: "router",
          label: "Router Jobs",
          badge: pendingJobsCount > 0 ? pendingJobsCount : undefined,
        },
        { id: "plans", label: "Plans & Profiles" },
        { id: "notifications", label: "Notifications" },
        { id: "audit", label: "Audit Log" },
      ],
    },
  ];

  const sectionMeta: Record<NavSection, { title: string; subtitle: string }> = {
    dashboard: {
      title: "Overview",
      subtitle: "Billing collection & PPPoE subscriber summary",
    },
    subscribers: {
      title: "Subscribers & PPPoE Accounts",
      subtitle: "Manage accounts, router profiles, and billing status",
    },
    invoices: {
      title: "Invoices & Billing",
      subtitle: "Track paid and unpaid cycles and settle balances",
    },
    reports: {
      title: "Billing & Collection Reports",
      subtitle: "Review billing-cycle collections and outstanding balances",
    },
    traffic: {
      title: "Live Traffic & WAN Status",
      subtitle: "RouterOS interface health and bandwidth telemetry",
    },
    plans: {
      title: "Plans & MikroTik Profiles",
      subtitle: "Speed tiers and PPP profile mappings",
    },
    router: {
      title: "MikroTik Router Jobs",
      subtitle: "Queued provision, suspend, and restore tasks",
    },
    audit: {
      title: "Audit Log",
      subtitle: "Administrative and operational activity trail",
    },
    notifications: {
      title: "Notification Outbox",
      subtitle: "Durable delivery status and retry history",
    },
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_right,_rgba(59,130,246,0.08),_transparent_34%),#f6f8fb] text-slate-800 dark:bg-[radial-gradient(circle_at_top_right,_rgba(59,130,246,0.12),_transparent_30%),#020617] dark:text-slate-100 flex antialiased transition-colors">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/25 dark:bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 left-0 z-40 w-60 shrink-0 bg-slate-50 border-r border-slate-200 text-slate-700 dark:bg-slate-950 dark:border-slate-800/80 dark:text-slate-300 flex flex-col justify-between shadow-xl shadow-slate-900/5 dark:shadow-2xl dark:shadow-slate-950/10 transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-semibold text-sm shadow-lg shadow-blue-950/40">
                N
              </div>
              <div className="leading-tight">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  Neighbor ISP
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-500">
                  Billing &amp; RouterOS
                </div>
              </div>
            </div>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm p-1"
              aria-label="Close sidebar"
            >
              ✕
            </button>
          </div>

          <nav className="p-3 space-y-5">
            {groups.map((group, idx) => (
              <div key={idx} className="space-y-1">
                {group.heading && (
                  <div className="px-3 pb-1 text-[10px] font-semibold tracking-[0.16em] text-slate-500 dark:text-slate-600 uppercase">
                    {group.heading}
                  </div>
                )}
                {group.items.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onSelectSection(item.id);
                        setMobileOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer ${
                        isActive
                          ? "bg-blue-100 text-blue-700 shadow-inner shadow-blue-500/5 dark:bg-blue-500/15 dark:text-blue-300"
                          : "text-slate-600 hover:bg-white hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full font-semibold tabular-nums ${
                            isActive
                              ? "bg-blue-200/70 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom DB Status (padded clear of Next.js dev badge) */}
        <div className="p-4 pb-14 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          {currentUser ? (
            <div className="flex items-center justify-between text-xs">
              <span className="truncate text-slate-600 dark:text-slate-400">
                {currentUser.username}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  currentUser.role === "ADMIN"
                    ? "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                    : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                }`}
              >
                {currentUser.role}
              </span>
            </div>
          ) : null}
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-500 font-medium">
              Neon Database
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                databaseHealthy
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-700 dark:text-rose-400"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  databaseHealthy ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              {databaseHealthy ? "Connected" : "Unavailable"}
            </span>
          </div>
          <button
            onClick={onRefresh}
            className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 transition cursor-pointer inline-flex items-center justify-center gap-1.5 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-800 dark:text-slate-200"
          >
            <RefreshIcon />
            <span>Sync Now</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              router.replace("/login");
              router.refresh();
            }}
            className="w-full py-2 px-3 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-950 transition cursor-pointer dark:text-slate-400 dark:hover:text-slate-200"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800 px-5 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm"
              aria-label="Open menu"
            >
              ☰
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-semibold tracking-tight text-slate-950 dark:text-white truncate">
                {sectionMeta[activeSection].title}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                {sectionMeta[activeSection].subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition cursor-pointer"
            >
              {darkMode ? <SunIcon /> : <MoonIcon />}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
            >
              <RefreshIcon />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 lg:px-8 lg:py-7 w-full">{children}</main>
      </div>
    </div>
  );
}