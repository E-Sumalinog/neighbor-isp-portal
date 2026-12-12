"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Unable to sign in");
      }
      router.replace(
        data.user?.role === "PLATFORM_OWNER" ? "/platform" : "/"
      );
      router.refresh();
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Unable to sign in"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.18),_transparent_32%),#020617] px-4 py-10 text-slate-100">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-5xl items-center justify-center">
        <section className="grid w-full overflow-hidden rounded-3xl border border-slate-800 bg-slate-950/90 shadow-2xl shadow-blue-950/30 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="hidden border-r border-slate-800 p-10 lg:block">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-lg font-bold">
                N
              </div>
              <div>
                <p className="font-semibold">Neighbor ISP</p>
                <p className="text-xs text-slate-500">Billing & RouterOS</p>
              </div>
            </div>
            <div className="mt-24">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-400">
                Operations portal
              </p>
              <h1 className="mt-3 text-4xl font-semibold tracking-tight">
                Manage your network with confidence.
              </h1>
              <p className="mt-4 max-w-md text-sm leading-6 text-slate-400">
                Subscribers, billing, RouterOS jobs, and live network telemetry
                in one secure workspace.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-10"
          >
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
                Authorized access
              </p>
              <h2 className="mt-2 text-2xl font-semibold">Sign in</h2>
              <p className="mt-2 text-sm text-slate-400">
                Use your platform owner or organization account.
              </p>
            </div>

            {error ? (
              <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                {error}
              </div>
            ) : null}

            <label className="block text-xs font-medium text-slate-300">
              Username
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                required
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </label>

            <label className="mt-5 block text-xs font-medium text-slate-300">
              Password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="mt-7 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
