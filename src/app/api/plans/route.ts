import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function GET(request: Request) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const plans = await prisma.plan.findMany({
      where: { organizationId },
      orderBy: { monthlyPrice: "asc" },
    });

    return NextResponse.json({ plans });
  } catch (error) {
    console.error("GET /api/plans error:", error);
    return NextResponse.json(
      { error: "Failed to fetch plans" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const body = await request.json();
    const {
      name,
      downloadMbps = 0,
      uploadMbps = 0,
      routerProfile = "default",
      monthlyPrice = "0.00",
    } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json(
        { error: "Plan name is required" },
        { status: 400 }
      );
    }

    const plan = await prisma.plan.create({
      data: {
        organizationId,
        name: String(name).trim(),
        downloadMbps: Number(downloadMbps) || 0,
        uploadMbps: Number(uploadMbps) || 0,
        routerProfile: String(routerProfile).trim() || "default",
        monthlyPrice: String(monthlyPrice),
      },
    });

    await writeAuditLog({
      action: "PLAN_CREATED",
      entityType: "Plan",
      entityId: plan.id,
      organizationId,
      details: {
        name: plan.name,
        routerProfile: plan.routerProfile,
      },
    });

    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    console.error("POST /api/plans error:", error);
    return NextResponse.json(
      { error: "Failed to create plan" },
      { status: 500 }
    );
  }
}