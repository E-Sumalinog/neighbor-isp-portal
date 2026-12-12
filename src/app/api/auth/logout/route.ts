import { NextResponse } from "next/server";
import { clearSessionCookie, readSessionCookie } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const sessionValue = request.headers
    .get("cookie")
    ?.split("; ")
    .find((item) => item.startsWith("neighbor-isp-session="))
    ?.slice("neighbor-isp-session=".length);
  const authSession = readSessionCookie(sessionValue);
  const cookie = clearSessionCookie();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookie.name, cookie.value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: cookie.maxAge,
  });
  await writeAuditLog({
    action: "LOGOUT",
    entityType: "Session",
    actor: authSession?.username ?? "admin",
    organizationId: authSession?.organizationId ?? null,
  });
  return response;
}
