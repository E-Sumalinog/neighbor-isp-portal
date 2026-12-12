import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { enqueueRouterJob } from "@/lib/router-jobs";
import { organizationIdFromHeaders } from "@/lib/tenant";

const ALLOWED_ACTIONS = [
  "CREATE_SECRET",
  "PROVISION_PPPOE",
  "SUSPEND_CLIENT",
  "RESTORE_CLIENT",
  "UPDATE_SPEED",
  "DELETE_SECRET",
] as const;

export async function GET(request: Request) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const url = new URL(request.url);
    const status = url.searchParams.get("status");

    const jobs = await prisma.routerJob.findMany({
      where:
        status && status !== "ALL"
          ? {
              status: status as
                | "PENDING"
                | "PROCESSING"
                | "RUNNING"
                | "COMPLETED"
                | "FAILED",
                client: { organizationId },
            }
          : { client: { organizationId } },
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
      where: {
        status: { in: ["PENDING", "PROCESSING", "RUNNING"] },
        client: { organizationId },
      },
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
    const organizationId = organizationIdFromHeaders(request.headers);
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

    const client = await prisma.client.findFirst({
      where: { id: clientId, organizationId },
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

      const queued = await enqueueRouterJob(tx, {
        clientId: client.id,
        action,
        payload: {
          pppoeUsername: client.pppoeUsername,
          pppoePassword: client.pppoePassword,
          routerProfile: client.plan.routerProfile,
          manualTrigger: true,
        },
      });
      const job = await tx.routerJob.findUnique({
        where: { id: queued.id },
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
      if (!job) {
        throw new Error("Queued router job could not be loaded");
      }

      return { job, created: queued.created };
    });

    await writeAuditLog({
      action: "ROUTER_JOB_QUEUED",
      entityType: "RouterJob",
      entityId: job.job.id,
      organizationId,
      details: {
        clientId: client.id,
        action,
        created: job.created,
      },
    });

    return NextResponse.json(
      { job: job.job, created: job.created },
      { status: job.created ? 201 : 200 }
    );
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

    const organizationId = organizationIdFromHeaders(request.headers);
    const failedJob = await prisma.routerJob.findFirst({
      where: { id: jobId },
      include: { client: { select: { organizationId: true } } },
    });
    if (!failedJob) {
      return NextResponse.json({ error: "Router job not found" }, { status: 404 });
    }
    if (failedJob.client.organizationId !== organizationId) {
      return NextResponse.json({ error: "Router job not found" }, { status: 404 });
    }
    if (failedJob.status !== "FAILED") {
      return NextResponse.json(
        { error: "Only failed router jobs can be retried" },
        { status: 409 }
      );
    }

    const activeJob = await prisma.routerJob.findFirst({
      where: {
        clientId: failedJob.clientId,
        action: failedJob.action,
        status: { in: ["PENDING", "PROCESSING", "RUNNING"] },
      },
    });
    if (activeJob) {
      return NextResponse.json(
        { error: "An active job for this subscriber and action already exists" },
        { status: 409 }
      );
    }

    const retried = await prisma.routerJob.update({
      where: { id: jobId },
      data: {
        status: "PENDING",
        errorMessage: null,
        processedAt: null,
      },
    });

    await writeAuditLog({
      action: "ROUTER_JOB_RETRIED",
      entityType: "RouterJob",
      entityId: jobId,
      organizationId,
    });

    return NextResponse.json({ job: retried });
  } catch (error) {
    console.error("PATCH /api/router-jobs error:", error);
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "An active job for this subscriber and action already exists" },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to retry router job" },
      { status: 500 }
    );
  }
}