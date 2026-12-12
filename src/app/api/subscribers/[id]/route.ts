import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { enqueueRouterJob } from "@/lib/router-jobs";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.client.findFirst({
      where: { id, organizationId },
      include: { plan: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Subscriber not found" },
        { status: 404 }
      );
    }

    const nextPlanId = body.planId ?? existing.planId;
    const nextPlan = await prisma.plan.findFirst({
      where: { id: nextPlanId, organizationId },
    });
    if (!nextPlan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const planChanged = nextPlan.id !== existing.planId;
    const nextUsername =
      body.pppoeUsername !== undefined
        ? String(body.pppoeUsername).trim()
        : existing.pppoeUsername;
    const credentialsChanged =
      nextUsername !== existing.pppoeUsername ||
      (body.pppoePassword !== undefined &&
        String(body.pppoePassword).trim() !== existing.pppoePassword);
    const statusChanged =
      body.status !== undefined && body.status !== existing.status;
    const updated = await prisma.$transaction(async (tx) => {
      const client = await tx.client.update({
        where: { id },
        data: {
          fullName:
            body.fullName !== undefined
              ? String(body.fullName).trim()
              : existing.fullName,
          phone: body.phone !== undefined ? body.phone || null : existing.phone,
          email: body.email !== undefined ? body.email || null : existing.email,
          telegramChatId:
            body.telegramChatId !== undefined
              ? body.telegramChatId || null
              : existing.telegramChatId,
          address:
            body.address !== undefined ? body.address || null : existing.address,
          pppoeUsername: nextUsername,
          pppoePassword:
            body.pppoePassword !== undefined
              ? String(body.pppoePassword).trim()
              : existing.pppoePassword,
          routerMac:
            body.routerMac !== undefined
              ? body.routerMac || null
              : existing.routerMac,
          billingDay:
            body.billingDay !== undefined
              ? Number(body.billingDay)
              : existing.billingDay,
          gracePeriodDays:
            body.gracePeriodDays !== undefined
              ? Number(body.gracePeriodDays)
              : existing.gracePeriodDays,
          status: body.status ?? existing.status,
          planId: nextPlan.id,
        },
        include: {
          plan: true,
          invoices: { orderBy: { dueDate: "desc" } },
        },
      });

      if (planChanged) {
        await enqueueRouterJob(tx, {
          clientId: client.id,
          action: "UPDATE_SPEED",
          payload: {
            pppoeUsername: client.pppoeUsername,
            routerProfile: nextPlan.routerProfile,
            downloadMbps: nextPlan.downloadMbps,
            uploadMbps: nextPlan.uploadMbps,
          },
        });
      }

      if (credentialsChanged) {
        await enqueueRouterJob(tx, {
          clientId: client.id,
          action: "CREATE_SECRET",
          payload: {
            pppoeUsername: client.pppoeUsername,
            pppoePassword: client.pppoePassword,
            routerProfile: nextPlan.routerProfile,
          },
        });
      }

      if (statusChanged) {
        const action =
          body.status === "SUSPENDED"
            ? "SUSPEND_CLIENT"
            : body.status === "ACTIVE"
              ? "RESTORE_CLIENT"
              : null;
        if (action) {
          await enqueueRouterJob(tx, {
            clientId: client.id,
            action,
            payload: {
              pppoeUsername: client.pppoeUsername,
              pppoePassword: client.pppoePassword,
              routerProfile: nextPlan.routerProfile,
            },
          });
        }
      }

      return client;
    });

    await writeAuditLog({
      action: "SUBSCRIBER_UPDATED",
      entityType: "Client",
      entityId: updated.id,
      organizationId,
      details: {
        planChanged,
        credentialsChanged,
        statusChanged,
      },
    });

    return NextResponse.json({ subscriber: updated, planChanged });
  } catch (error) {
    console.error("PATCH /api/subscribers/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update subscriber" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const organizationId = organizationIdFromHeaders(_request.headers);
    const { id } = await context.params;

    const existing = await prisma.client.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Subscriber not found" },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.client.update({
        where: { id },
        data: {
          status: "TERMINATED",
          isOnline: false,
          deletionRequestedAt: new Date(),
        },
      });
      await enqueueRouterJob(tx, {
        clientId: id,
        action: "DELETE_SECRET",
        payload: {
          pppoeUsername: existing.pppoeUsername,
        },
      });
    });

    await writeAuditLog({
      action: "SUBSCRIBER_DELETED",
      entityType: "Client",
      entityId: id,
      organizationId,
      details: {
        accountNumber: existing.accountNumber,
        pppoeUsername: existing.pppoeUsername,
      },
    });

    return NextResponse.json({
      deleted: true,
      pendingRouterDeletion: true,
      id,
    });
  } catch (error) {
    console.error("DELETE /api/subscribers/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete subscriber" },
      { status: 500 }
    );
  }
}