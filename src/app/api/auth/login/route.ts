import { NextResponse } from "next/server";
import {
  createSessionCookie,
  verifyCredentials,
  verifyPassword,
} from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password =
      typeof body.password === "string" ? body.password : "";

    const platformRole = verifyCredentials(username, password);
    if (platformRole === "PLATFORM_OWNER") {
      const session = createSessionCookie(username, platformRole);
      const response = NextResponse.json({
        ok: true,
        user: { username, role: platformRole },
      });
      response.cookies.set(session.name, session.value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: session.maxAge,
      });
      await writeAuditLog({
        action: "LOGIN",
        entityType: "Session",
        actor: username,
        organizationId: null,
        details: {
          ipAddress:
            request.headers.get("x-forwarded-for")?.split(",")[0] || null,
          userAgent: request.headers.get("user-agent"),
          role: platformRole,
        },
      });
      return response;
    }

    const tenantUser = await prisma.tenantUser.findUnique({
      where: { username },
    });
    if (
      !tenantUser ||
      !tenantUser.isActive ||
      !(await verifyPassword(password, tenantUser.passwordHash))
    ) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    const session = createSessionCookie(
      username,
      tenantUser.role,
      tenantUser.organizationId
    );
    const response = NextResponse.json({
      ok: true,
      user: {
        username,
        role: tenantUser.role,
        organizationId: tenantUser.organizationId,
      },
    });
    response.cookies.set(session.name, session.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: session.maxAge,
    });
    await writeAuditLog({
      action: "LOGIN",
      entityType: "Session",
      actor: username,
      organizationId: tenantUser.organizationId,
      details: {
        ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0] || null,
        userAgent: request.headers.get("user-agent"),
        role: tenantUser.role,
      },
    });
    return response;
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json(
      { error: "Unable to sign in" },
      { status: 500 }
    );
  }
}
