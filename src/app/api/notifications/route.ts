import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function GET(request: Request) {
  try {
    const notifications = await prisma.notificationOutbox.findMany({
      where: { organizationId: organizationIdFromHeaders(request.headers) },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ notifications });
  } catch (error) {
    console.error("GET /api/notifications error:", error);
    return NextResponse.json(
      { error: "Failed to load notifications" },
      { status: 500 }
    );
  }
}
