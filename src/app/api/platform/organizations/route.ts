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

export async function GET() {
  try {
    const organizations = await prisma.organization.findMany({
      include: {
        users: {
          select: {
            id: true,
            username: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
        _count: {
          select: { clients: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ organizations });
  } catch (error) {
    console.error("GET /api/platform/organizations error:", error);
    return NextResponse.json(
      { error: "Failed to load organizations" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role === "VIEWER" ? "VIEWER" : "ADMIN";

    if (
      !name ||
      name.length > 120 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !/^[A-Za-z0-9._-]{3,64}$/.test(username) ||
      password.length < 12
    ) {
      return NextResponse.json(
        {
          error:
            "Provide a name, lowercase URL slug, valid username, and password of at least 12 characters",
        },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);
    const organization = await prisma.organization.create({
      data: {
        name,
        slug,
        users: {
          create: {
            username,
            passwordHash,
            role,
          },
        },
      },
      include: {
        users: {
          select: { id: true, username: true, role: true, isActive: true },
        },
      },
    });

    await writeAuditLog({
      action: "ORGANIZATION_CREATED",
      entityType: "Organization",
      entityId: organization.id,
      actor: actorFromHeaders(request.headers),
      organizationId: null,
      details: { name, slug, initialUsername: username, initialRole: role },
    });
    return NextResponse.json({ organization }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: "That organization slug or username is already in use" },
        { status: 409 }
      );
    }
    console.error("POST /api/platform/organizations error:", error);
    return NextResponse.json({ error: "Failed to create organization" }, { status: 500 });
  }
}
