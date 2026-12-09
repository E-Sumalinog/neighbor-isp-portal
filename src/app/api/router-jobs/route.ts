import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const ALLOWED_ACTIONS = [
  "PROVISION_PPPOE",
  "SUSPEND_CLIENT",
  "RESTORE_CLIENT",
  "UPDATE_SPEED",
] as const;

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const status = url.searchParams.get("status");

    const jobs = await prisma.routerJob.findMany({
      where:
        status && status !== "ALL"
          ? { status: status as "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" }
          : undefined,
      include: {
        client: {
          select: {
            id: true,
            accountNumber: true,
            fullName: true,
            pppoeUsername: true,
            status: true,
            plan: {
              select: {
                name: true,
                routerProfile: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const pendingCount = await prisma.routerJob.count({
      where: { status: { in: ["PENDING", "RUNNING"] } },
    });

    return NextResponse.json({ jobs, pendingCount });
  } catch (error) {
    console.error("GET /api/router-jobs error:", error);
    return NextResponse.json(
      { error: "Failed to fetch router jobs" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { clientId, action } = body;

    if (
      !clientId ||
      !ALLOWED_ACTIONS.includes(action as (typeof ALLOWED_ACTIONS)[number])
    ) {
      return NextResponse.json(
        { error: "Valid clientId and action are required" },
        { status: 400 }
      );
    }

    const client = await prisma.client.findUnique({
      where: { id: clientId },
      include: { plan: true },
    });

    if (!client) {
      return NextResponse.json(
        { error: "Subscriber not found" },
        { status: 404 }
      );
    }

    const nextClientStatus =
      action === "SUSPEND_CLIENT"
        ? "SUSPENDED"
        : action === "RESTORE_CLIENT"
          ? "ACTIVE"
          : client.status;

    const job = await prisma.$transaction(async (tx) => {
      if (nextClientStatus !== client.status) {
        await tx.client.update({
          where: { id: client.id },
          data: { status: nextClientStatus },
        });
      }

      return tx.routerJob.create({
        data: {
          clientId: client.id,
          action,
          payload: {
            pppoeUsername: client.pppoeUsername,
            routerProfile: client.plan.routerProfile,
            manualTrigger: true,
          },
          status: "PENDING",
        },
        include: {
          client: {
            select: {
              id: true,
              accountNumber: true,
              fullName: true,
              pppoeUsername: true,
              status: true,
              plan: {
                select: {
                  name: true,
                  routerProfile: true,
                },
              },
            },
          },
        },
      });
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    console.error("POST /api/router-jobs error:", error);
    return NextResponse.json(
      { error: "Failed to queue router job" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { jobId } = body;

    if (!jobId) {
      return NextResponse.json({ error: "jobId is required" }, { status: 400 });
    }

    const retried = await prisma.routerJob.update({
      where: { id: jobId },
      data: {
        status: "PENDING",
        errorMessage: null,
        processedAt: null,
      },
    });

    return NextResponse.json({ job: retried });
  } catch (error) {
    console.error("PATCH /api/router-jobs error:", error);
    return NextResponse.json(
      { error: "Failed to retry router job" },
      { status: 500 }
    );
  }
}