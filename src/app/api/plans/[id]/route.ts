import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.plan.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const updated = await prisma.plan.update({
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
    const { id } = await context.params;

    const assignedCount = await prisma.client.count({
      where: { planId: id },
    });

    if (assignedCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete plan while ${assignedCount} subscriber(s) are assigned to it.`,
        },
        { status: 400 }
      );
    }

    await prisma.plan.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("DELETE /api/plans/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete plan" },
      { status: 500 }
    );
  }
}