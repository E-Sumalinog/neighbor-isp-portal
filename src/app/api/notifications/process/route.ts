import { NextResponse } from "next/server";
import { readSessionCookie } from "@/lib/auth";
import { verifyCronAuthorization } from "@/lib/cron-auth";
import { processNotificationOutbox } from "@/lib/notifications";

async function process(request: Request) {
  try {
    const cookieValue = request.headers
      .get("cookie")
      ?.split("; ")
      .find((item) => item.startsWith("neighbor-isp-session="))
      ?.slice("neighbor-isp-session=".length);
    const session = readSessionCookie(cookieValue);
    const cronAuth = verifyCronAuthorization(request);
    const isCron = cronAuth === "authorized";

    const isTenantAdmin =
      session?.role === "ADMIN" && Boolean(session.organizationId);
    if (!isCron && !isTenantAdmin) {
      return NextResponse.json(
        {
          error:
            cronAuth === "missing-secret"
              ? "CRON_SECRET is not configured"
              : "Unauthorized",
        },
        { status: cronAuth === "missing-secret" ? 503 : 401 }
      );
    }

    const result = await processNotificationOutbox(
      25,
      isCron ? undefined : session?.organizationId ?? undefined
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("POST /api/notifications/process error:", error);
    return NextResponse.json(
      { error: "Failed to process notification outbox" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return process(request);
}

export async function POST(request: Request) {
  return process(request);
}
