import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { organizationIdFromHeaders } from "@/lib/tenant";

function csvValue(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { organizationId: organizationIdFromHeaders(request.headers) },
      include: {
        client: {
          select: {
            accountNumber: true,
            fullName: true,
            pppoeUsername: true,
          },
        },
      },
      orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
    });

    const rows = [
      [
        "Invoice",
        "Billing Month",
        "Account",
        "Subscriber",
        "PPPoE User",
        "Amount",
        "Due Date",
        "Status",
        "Paid At",
        "Payment Method",
        "Reference",
      ],
      ...invoices.map((invoice) => [
        invoice.invoiceNumber,
        invoice.billingMonth,
        invoice.client.accountNumber,
        invoice.client.fullName,
        invoice.client.pppoeUsername,
        invoice.amount.toString(),
        invoice.dueDate.toISOString(),
        invoice.status,
        invoice.paidAt?.toISOString() ?? "",
        invoice.paymentMethod ?? "",
        invoice.referenceNo ?? "",
      ]),
    ];

    const csv = rows.map((row) => row.map(csvValue).join(",")).join("\r\n");
    return new NextResponse(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="neighbor-isp-invoices.csv"',
      },
    });
  } catch (error) {
    console.error("GET /api/invoices/export error:", error);
    return NextResponse.json(
      { error: "Failed to export invoices" },
      { status: 500 }
    );
  }
}
