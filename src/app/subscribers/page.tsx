import { prisma } from "@/lib/prisma";
import { SubscriberActions } from "@/components/subscriber-actions";
import { headers } from "next/headers";
import { organizationIdFromHeaders } from "@/lib/tenant";

export const instant = false;

export default async function SubscribersPage() {
  const organizationId = organizationIdFromHeaders(await headers());
  const clients = await prisma.client.findMany({
    where: { organizationId, deletionRequestedAt: null },
    include: { plan: true },
    orderBy: { pppoeUsername: "asc" },
  });

  return (
    <div className="min-h-screen space-y-6 bg-[radial-gradient(circle_at_top_right,_rgba(59,130,246,0.12),_transparent_32%),#f8fafc] p-5 text-slate-900 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">
            Operations
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Subscribers
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage PPPoE accounts, suspension state, and session presence
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm">
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-emerald-500" />
          {clients.filter((c) => c.isOnline).length} of {clients.length} online
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">PPPoE User</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Session</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {clients.map((client) => {
              const isSuspended = client.status.toUpperCase() === "SUSPENDED";

              return (
                <tr key={client.id} className="transition hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {client.pppoeUsername}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        isSuspended
                          ? "bg-amber-50 text-amber-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {client.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        client.isOnline ? "text-emerald-600" : "text-slate-400"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          client.isOnline ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                      />
                      {client.isOnline ? "ONLINE" : "OFFLINE"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <SubscriberActions
                        clientId={client.id}
                        status={client.status}
                        routerProfile={client.plan.routerProfile}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}