import { NextRequest, NextResponse } from "next/server";
import { canPerformMutation, readSessionCookie } from "@/lib/auth";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = request.cookies.get("neighbor-isp-session")?.value;

  if (pathname === "/login") {
    const authSession = readSessionCookie(session);
    if (authSession) {
      return NextResponse.redirect(
        new URL(
          authSession.role === "PLATFORM_OWNER" ? "/platform" : "/",
          request.url
        )
      );
    }
    return NextResponse.next();
  }

  if (
    pathname.startsWith("/api/auth/login") ||
    pathname.startsWith("/api/auth/logout") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/api/notifications/process") ||
    pathname.startsWith("/api/public-payments/gcash-qr/")
  ) {
    return NextResponse.next();
  }

  const authSession = readSessionCookie(session);
  if (!authSession) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isPlatformPath =
    pathname === "/platform" ||
    pathname.startsWith("/platform/") ||
    pathname.startsWith("/api/platform/");
  if (isPlatformPath && authSession.role !== "PLATFORM_OWNER") {
    return pathname.startsWith("/api/")
      ? NextResponse.json({ error: "Forbidden" }, { status: 403 })
      : NextResponse.redirect(new URL("/", request.url));
  }
  if (
    !isPlatformPath &&
    authSession.role === "PLATFORM_OWNER" &&
    !pathname.startsWith("/api/auth/session")
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Sign in with an organization user to access tenant data" },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL("/platform", request.url));
  }
  if (
    !isPlatformPath &&
    !pathname.startsWith("/api/auth/session") &&
    !authSession.organizationId
  ) {
    return NextResponse.json(
      { error: "Organization context is missing" },
      { status: 403 }
    );
  }

  const mutationMethods = ["POST", "PUT", "PATCH", "DELETE"];
  const isServerAction =
    request.method === "POST" && request.headers.has("next-action");
  if (
    ((pathname.startsWith("/api/") &&
      mutationMethods.includes(request.method)) ||
      isServerAction) &&
      !canPerformMutation(authSession.role) &&
      !(isPlatformPath && authSession.role === "PLATFORM_OWNER")
  ) {
    return NextResponse.json(
      { error: "Viewer accounts are read-only" },
      { status: 403 }
    );
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-auth-user", authSession.username);
  requestHeaders.set("x-auth-role", authSession.role);
  if (authSession.organizationId) {
    requestHeaders.set("x-organization-id", authSession.organizationId);
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/",
    "/subscribers/:path*",
    "/platform/:path*",
    "/login",
    "/api/:path*",
  ],
};
