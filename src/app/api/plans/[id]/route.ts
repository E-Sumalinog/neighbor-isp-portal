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

    const existing = await prisma.plan.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const plan = await tx.plan.update({
        where: { id },
        data: {
          name:
            body.name !== undefined ? String(body.name).trim() : existing.name,
          downloadMbps:
            body.downloadMbps !== undefined
              ? Number(body.downloadMbps)
              : existing.downloadMbps,
          uploadMbps:
            body.uploadMbps !== undefined
              ? Number(body.uploadMbps)
              : existing.uploadMbps,
          routerProfile:
            body.routerProfile !== undefined
              ? String(body.routerProfile).trim()
              : existing.routerProfile,
          monthlyPrice:
            body.monthlyPrice !== undefined
              ? String(body.monthlyPrice)
              : existing.monthlyPrice,
        },
      });

      const routerConfigChanged =
        plan.downloadMbps !== existing.downloadMbps ||
        plan.uploadMbps !== existing.uploadMbps ||
        plan.routerProfile !== existing.routerProfile;

      if (routerConfigChanged) {
        const clients = await tx.client.findMany({
          where: {
            planId: id,
            organizationId,
            deletionRequestedAt: null,
          },
          select: {
            id: true,
            pppoeUsername: true,
          },
        });
        for (const client of clients) {
          await enqueueRouterJob(tx, {
            clientId: client.id,
            action: "UPDATE_SPEED",
            payload: {
              pppoeUsername: client.pppoeUsername,
              routerProfile: plan.routerProfile,
              downloadMbps: plan.downloadMbps,
              uploadMbps: plan.uploadMbps,
            },
          });
        }
      }

      return plan;
    });

    await writeAuditLog({
      action: "PLAN_UPDATED",
      entityType: "Plan",
      entityId: updated.id,
      organizationId,
      details: {
        routerProfile: updated.routerProfile,
        downloadMbps: updated.downloadMbps,
        uploadMbps: updated.uploadMbps,
      },
    });

    return NextResponse.json({ plan: updated });
  } catch (error) {
    console.error("PATCH /api/plans/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update plan" },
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

    const assignedCount = await prisma.client.count({
      where: { planId: id, organizationId },
    });

    if (assignedCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete plan while ${assignedCount} subscriber(s) are assigned to it.`,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.plan.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    await prisma.plan.delete({ where: { id } });
    await writeAuditLog({
      action: "PLAN_DELETED",
      entityType: "Plan",
      entityId: id,
      organizationId,
      details: { name: existing.name },
    });
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("DELETE /api/plans/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete plan" },
      { status: 500 }
    );
  }
}