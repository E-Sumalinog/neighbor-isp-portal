import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { actorFromHeaders } from "@/lib/tenant";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await context.params;
    const body = await request.json();
    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role === "VIEWER" ? "VIEWER" : "ADMIN";

    if (!/^[A-Za-z0-9._-]{3,64}$/.test(username) || password.length < 12) {
      return NextResponse.json(
        { error: "Provide a valid username and password of at least 12 characters" },
        { status: 400 }
      );
    }

    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!organization) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 }
      );
    }

    const user = await prisma.tenantUser.create({
      data: {
        organizationId,
        username,
        passwordHash: await hashPassword(password),
        role,
      },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    await writeAuditLog({
      action: "TENANT_USER_CREATED",
      entityType: "TenantUser",
      entityId: user.id,
      actor: actorFromHeaders(request.headers),
      organizationId,
      details: { username, role },
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: "That username is already in use" },
        { status: 409 }
      );
    }
    console.error("POST /api/platform/organizations/[id]/users error:", error);
    return NextResponse.json({ error: "Failed to create tenant user" }, { status: 500 });
  }
}
