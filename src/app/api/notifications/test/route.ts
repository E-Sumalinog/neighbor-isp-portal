import { NextResponse } from "next/server";
import {
  getNotificationSetupStatus,
  processNotificationOutbox,
  queueTestNotification,
} from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function POST(request: Request) {
  if (request.headers.get("x-auth-role") !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A test channel is required" }, {
      status: 400,
    });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("channel" in body) ||
    (body.channel !== "EMAIL" && body.channel !== "TELEGRAM")
  ) {
    return NextResponse.json({ error: "Choose EMAIL or TELEGRAM" }, {
      status: 400,
    });
  }

  const channel = body.channel;
  const setup = getNotificationSetupStatus();
  if (!setup.testMode) {
    return NextResponse.json(
      { error: "Enable NOTIFICATION_TEST_MODE before sending test messages" },
      { status: 409 }
    );
  }
  if (channel === "EMAIL" && !setup.emailReady) {
    return NextResponse.json(
      { error: "Complete the test email and Gmail SMTP configuration first" },
      { status: 503 }
    );
  }
  if (channel === "TELEGRAM" && !setup.telegramReady) {
    return NextResponse.json(
      { error: "Configure the Telegram bot token and test chat ID first" },
      { status: 503 }
    );
  }

  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const queued = await queueTestNotification(channel, organizationId);
    await processNotificationOutbox(1, organizationId, queued.id);
    const result = await prisma.notificationOutbox.findUnique({
      where: { id: queued.id },
      select: { status: true, lastError: true },
    });

    if (result?.status !== "SENT") {
      return NextResponse.json(
        {
          error: result?.lastError ?? "Notification test did not complete",
          status: result?.status ?? "UNKNOWN",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, status: result.status });
  } catch (error) {
    console.error("POST /api/notifications/test error:", error);
    return NextResponse.json(
      { error: "Failed to send notification test" },
      { status: 500 }
    );
  }
}
