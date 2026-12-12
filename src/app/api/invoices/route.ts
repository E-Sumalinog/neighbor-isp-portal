import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function GET(request: Request) {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { organizationId: organizationIdFromHeaders(request.headers) },
      include: {
        client: {
          select: {
            id: true,
            accountNumber: true,
            fullName: true,
            pppoeUsername: true,
            status: true,
          },
        },
      },
      orderBy: { dueDate: "desc" },
      take: 200,
    });

    return NextResponse.json({ invoices });
  } catch (error) {
    console.error("GET /api/invoices error:", error);
    return NextResponse.json(
      { error: "Failed to load invoices" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const body = await request.json();
    const { clientId, billingMonth, amount, dueDate, invoiceNumber } = body;

    if (!clientId || !billingMonth || amount === undefined || !dueDate) {
      return NextResponse.json(
        { error: "clientId, billingMonth, amount, and dueDate are required" },
        { status: 400 }
      );
    }

    const client = await prisma.client.findFirst({
      where: { id: clientId, organizationId },
    });
    if (!client) {
      return NextResponse.json(
        { error: "Subscriber not found" },
        { status: 404 }
      );
    }

    const generatedNumber =
      invoiceNumber && String(invoiceNumber).trim()
        ? String(invoiceNumber).trim()
        : `INV-${String(billingMonth).replace("-", "")}-${client.accountNumber}-${Date.now()
            .toString()
            .slice(-4)}`;

    const invoice = await prisma.invoice.create({
      data: {
        organizationId,
        invoiceNumber: generatedNumber,
        clientId,
        billingMonth: String(billingMonth).trim(),
        amount: String(amount),
        dueDate: new Date(dueDate),
        status: "UNPAID",
      },
      include: {
        client: {
          select: {
            id: true,
            accountNumber: true,
            fullName: true,
            pppoeUsername: true,
            status: true,
          },
        },
      },
    });

    await writeAuditLog({
      action: "INVOICE_CREATED",
      entityType: "Invoice",
      entityId: invoice.id,
      organizationId,
      details: {
        invoiceNumber: invoice.invoiceNumber,
        clientId,
        billingMonth,
      },
    });

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (error) {
    console.error("POST /api/invoices error:", error);
    return NextResponse.json(
      { error: "Failed to create invoice" },
      { status: 500 }
    );
  }
}