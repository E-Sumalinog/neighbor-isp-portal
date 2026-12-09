import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const plans = await prisma.plan.findMany({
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
        name: String(name).trim(),
        downloadMbps: Number(downloadMbps) || 0,
        uploadMbps: Number(uploadMbps) || 0,
        routerProfile: String(routerProfile).trim() || "default",
        monthlyPrice: String(monthlyPrice),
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