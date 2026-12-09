import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [wanLinks, sessions] = await Promise.all([
      prisma.wanStatus.findMany({
        orderBy: { checkedAt: "desc" },
      }),
      prisma.client.findMany({
        select: {
          id: true,
          accountNumber: true,
          fullName: true,
          pppoeUsername: true,
          status: true,
          isOnline: true,
          lastSeenAt: true,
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