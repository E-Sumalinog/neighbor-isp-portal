"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type TenantUser = {
  id: string;
  username: string;
  role: "ADMIN" | "VIEWER";
  isActive: boolean;
  createdAt: string;
};

type Organization = {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  users: TenantUser[];
  _count: { clients: number };
};

export default function PlatformPage() {
  const router = useRouter();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [initialUsername, setInitialUsername] = useState("");
  const [initialPassword, setInitialPassword] = useState("");
  const [initialRole, setInitialRole] = useState<"ADMIN" | "VIEWER">("ADMIN");
  const [creating, setCreating] = useState(false);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "VIEWER">("ADMIN");
  const [addingUser, setAddingUser] = useState(false);

  const loadOrganizations = useCallback(async () => {
    try {
      const response = await fetch("/api/platform/organizations", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to load organizations");
      setOrganizations(data.organizations ?? []);
      if (data.organizations?.length) {
        setSelectedOrganizationId((current) => current || data.organizations[0].id);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load organizations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadOrganizations();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadOrganizations]);

  function updateName(value: string) {
    setName(value);
    setSlug(
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    );
  }

  async function createOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    try {
      const response = await fetch("/api/platform/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          username: initialUsername,
          password: initialPassword,
          role: initialRole,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create organization");
      setName("");
      setSlug("");
      setInitialUsername("");
      setInitialPassword("");
      setInitialRole("ADMIN");
      setSelectedOrganizationId(data.organization.id);
      toast.success("Organization and initial user created.");
      await loadOrganizations();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create organization");
    } finally {
      setCreating(false);
    }
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOrganizationId) return;
    setAddingUser(true);
    try {
      const response = await fetch(
        `/api/platform/organizations/${selectedOrganizationId}/users`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password, role }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create user");
      setUsername("");
      setPassword("");
      setRole("ADMIN");
      toast.success("Organization user created.");
      await loadOrganizations();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create user");
    } finally {
      setAddingUser(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">
              Platform owner
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              ISP organizations
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Each organization has isolated subscribers, plans, invoices, jobs,
              telemetry, audit records, and notifications.
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-white dark:border-slate-700 dark:hover:bg-slate-900"
          >
            Sign out
          </button>
        </header>

        <section className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={createOrganization}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h2 className="font-semibold">Create organization</h2>
              <p className="mt-1 text-xs text-slate-500">
                Creates its first staff account at the same time.
              </p>
            </div>
            <label className="block text-sm">
              Organization name
              <input
                className={inputClass}
                value={name}
                onChange={(event) => updateName(event.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label className="block text-sm">
              URL slug
              <input
                className={inputClass}
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                required
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                Initial username
                <input
                  className={inputClass}
                  value={initialUsername}
                  onChange={(event) => setInitialUsername(event.target.value)}
                  minLength={3}
                  maxLength={64}
                  required
                />
              </label>
              <label className="block text-sm">
                Initial role
                <select
                  className={inputClass}
                  value={initialRole}
                  onChange={(event) =>
                    setInitialRole(event.target.value as "ADMIN" | "VIEWER")
                  }
                >
                  <option value="ADMIN">Administrator</option>
                  <option value="VIEWER">Read-only viewer</option>
                </select>
              </label>
            </div>
            <label className="block text-sm">
              Temporary password (12+ characters)
              <input
                className={inputClass}
                type="password"
                value={initialPassword}
                onChange={(event) => setInitialPassword(event.target.value)}
                minLength={12}
                autoComplete="new-password"
                required
              />
            </label>
            <button
              disabled={creating}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create organization"}
            </button>
          </form>

          <form
            onSubmit={createUser}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h2 className="font-semibold">Add organization user</h2>
              <p className="mt-1 text-xs text-slate-500">
                Usernames are globally unique; each account belongs to one ISP.
              </p>
            </div>
            <label className="block text-sm">
              Organization
              <select
                className={inputClass}
                value={selectedOrganizationId}
                onChange={(event) => setSelectedOrganizationId(event.target.value)}
                required
              >
                {organizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Username
              <input
                className={inputClass}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                minLength={3}
                maxLength={64}
                required
              />
            </label>
            <label className="block text-sm">
              Temporary password (12+ characters)
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={12}
                autoComplete="new-password"
                required
              />
            </label>
            <label className="block text-sm">
              Role
              <select
                className={inputClass}
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as "ADMIN" | "VIEWER")
                }
              >
                <option value="ADMIN">Administrator</option>
                <option value="VIEWER">Read-only viewer</option>
              </select>
            </label>
            <button
              disabled={addingUser || organizations.length === 0}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60 dark:bg-slate-700"
            >
              {addingUser ? "Adding..." : "Add user"}
            </button>
          </form>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="font-semibold">Organizations and staff</h2>
          </div>
          {loading ? (
            <p className="p-5 text-sm text-slate-500">Loading organizations...</p>
          ) : organizations.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              No organizations found. Create one above.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {organizations.map((organization) => (
                <article key={organization.id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{organization.name}</h3>
                      <p className="text-xs text-slate-500">
                        /{organization.slug} · {organization._count.clients} subscribers
                      </p>
                    </div>
                    <span className="text-xs text-slate-500">
                      {organization.users.length} staff
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {organization.users.map((user) => (
                      <span
                        key={user.id}
                        className="rounded-full bg-slate-100 px-3 py-1 text-xs dark:bg-slate-800"
                      >
                        {user.username} · {user.role}
                        {!user.isActive ? " · inactive" : ""}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
