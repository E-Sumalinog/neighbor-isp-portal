import { NextResponse } from "next/server";
import { getNotificationSetupStatus } from "@/lib/notifications";

export async function GET(request: Request) {
  if (!request.headers.get("x-organization-id")) {
    return NextResponse.json(
      { error: "Organization context is missing" },
      { status: 403 }
    );
  }

  return NextResponse.json(getNotificationSetupStatus());
}
