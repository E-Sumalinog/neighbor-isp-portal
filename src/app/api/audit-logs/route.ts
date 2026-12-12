import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function GET(request: Request) {
  try {
    const logs = await prisma.auditLog.findMany({
      where: { organizationId: organizationIdFromHeaders(request.headers) },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ logs });
  } catch (error) {
    console.error("GET /api/audit-logs error:", error);
    return NextResponse.json(
      { error: "Failed to load audit logs" },
      { status: 500 }
    );
  }
}
