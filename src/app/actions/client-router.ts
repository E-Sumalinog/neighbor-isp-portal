"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { enqueueRouterJob } from "@/lib/router-jobs";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function setClientSuspension(
  clientId: string,
  suspend: boolean,
  routerProfile = "default"
) {
  if (!clientId || typeof clientId !== "string") {
    throw new Error("Invalid client ID");
  }

  const requestHeaders = await headers();
  const organizationId = organizationIdFromHeaders(requestHeaders);
  const client = await prisma.client.findFirst({
    where: { id: clientId, organizationId },
    select: {
      id: true,
      pppoeUsername: true,
      pppoePassword: true,
    },
  });

  if (!client) {
    throw new Error("Client not found");
  }

  const targetProfile = routerProfile.trim() || "default";

  await prisma.$transaction(async (tx) => {
    await tx.client.update({
      where: { id: client.id },
      data: {
        status: suspend ? "SUSPENDED" : "ACTIVE",
        ...(suspend ? { isOnline: false } : {}),
      },
    });

    await enqueueRouterJob(tx, {
      clientId: client.id,
      action: suspend ? "SUSPEND_CLIENT" : "RESTORE_CLIENT",
      payload: {
        pppoeUsername: client.pppoeUsername,
        pppoePassword: client.pppoePassword,
        routerProfile: targetProfile,
      },
    });
  });

  revalidatePath("/subscribers");
  revalidatePath("/live-traffic");
  revalidatePath("/router-jobs");
  revalidatePath("/");
}