import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.client.findUnique({
      where: { id },
      include: { plan: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Subscriber not found" },
        { status: 404 }
      );
    }

    const nextPlanId = body.planId ?? existing.planId;
    const nextPlan = await prisma.plan.findUnique({ where: { id: nextPlanId } });
    if (!nextPlan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const planChanged = nextPlan.id !== existing.planId;
    const nextUsername =
      body.pppoeUsername !== undefined
        ? String(body.pppoeUsername).trim()
        : existing.pppoeUsername;

    const updated = await prisma.$transaction(async (tx) => {
      const client = await tx.client.update({
        where: { id },
        data: {
          fullName:
            body.fullName !== undefined
              ? String(body.fullName).trim()
              : existing.fullName,
          phone: body.phone !== undefined ? body.phone || null : existing.phone,
          address:
            body.address !== undefined ? body.address || null : existing.address,
          pppoeUsername: nextUsername,
          pppoePassword:
            body.pppoePassword !== undefined
              ? String(body.pppoePassword).trim()
              : existing.pppoePassword,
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
        await tx.routerJob.create({
          data: {
            clientId: client.id,
            action: "UPDATE_SPEED",
            payload: {
              pppoeUsername: client.pppoeUsername,
              routerProfile: nextPlan.routerProfile,
              downloadMbps: nextPlan.downloadMbps,
              uploadMbps: nextPlan.uploadMbps,
            },
            status: "PENDING",
          },
        });
      }

      return client;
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
    const { id } = await context.params;

    const existing = await prisma.client.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Subscriber not found" },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.routerJob.deleteMany({ where: { clientId: id } });
      await tx.invoice.deleteMany({ where: { clientId: id } });
      await tx.client.delete({ where: { id } });
    });

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("DELETE /api/subscribers/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete subscriber" },
      { status: 500 }
    );
  }
}