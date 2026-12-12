import { NextResponse } from "next/server";
import { readSessionCookie } from "@/lib/auth";

export async function GET(request: Request) {
  const session = readSessionCookie(
    request.headers
      .get("cookie")
      ?.split("; ")
      .find((item) => item.startsWith("neighbor-isp-session="))
      ?.slice("neighbor-isp-session=".length)
  );

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      username: session.username,
      role: session.role,
      organizationId: session.organizationId,
    },
  });
}
