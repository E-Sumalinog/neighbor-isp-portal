import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function GET(request: Request) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const [wanLinks, sessions] = await Promise.all([
      prisma.wanStatus.findMany({
        where: { organizationId },
        orderBy: { checkedAt: "desc" },
      }),
      prisma.client.findMany({
        where: { organizationId },
        select: {
          id: true,
          accountNumber: true,
          fullName: true,
          pppoeUsername: true,
          status: true,
          isOnline: true,
          lastSeenAt: true,
          rxMbps: true,
          txMbps: true,
          totalRxMb: true,
          totalTxMb: true,
          routerIp: true,
          plan: {
            select: {
              name: true,
              routerProfile: true,
              downloadMbps: true,
              uploadMbps: true,
            },
          },
        },
        orderBy: [{ isOnline: "desc" }, { accountNumber: "asc" }],
      }),
    ]);

    return NextResponse.json({ wanLinks, sessions });
  } catch (error) {
    console.error("GET /api/wan error:", error);
    return NextResponse.json(
      { error: "Failed to load WAN and session telemetry" },
      { status: 500 }
    );
  }
}