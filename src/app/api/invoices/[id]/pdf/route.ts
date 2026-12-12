import { NextResponse } from "next/server";
import { createInvoicePdf } from "@/lib/invoice-pdf";
import { prisma } from "@/lib/prisma";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const { id } = await context.params;
    const invoice = await prisma.invoice.findFirst({
      where: { id, organizationId },
      include: {
        organization: { select: { name: true } },
        client: {
          include: { plan: true },
        },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const pdf = await createInvoicePdf({
      invoiceNumber: invoice.invoiceNumber,
      billingMonth: invoice.billingMonth,
      amount: invoice.amount.toFixed(2),
      status: invoice.status,
      createdAt: invoice.createdAt,
      dueDate: invoice.dueDate,
      paidAt: invoice.paidAt,
      paymentMethod: invoice.paymentMethod,
      referenceNo: invoice.referenceNo,
      organization: invoice.organization,
      client: {
        accountNumber: invoice.client.accountNumber,
        fullName: invoice.client.fullName,
        address: invoice.client.address,
        phone: invoice.client.phone,
        email: invoice.client.email,
        plan: {
          name: invoice.client.plan.name,
          routerProfile: invoice.client.plan.routerProfile,
          downloadMbps: invoice.client.plan.downloadMbps,
          uploadMbps: invoice.client.plan.uploadMbps,
        },
      },
    });

    const filename = invoice.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "_");
    const body = new ArrayBuffer(pdf.byteLength);
    new Uint8Array(body).set(pdf);
    return new NextResponse(body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/invoices/[id]/pdf error:", error);
    return NextResponse.json(
      { error: "Failed to generate invoice PDF" },
      { status: 500 }
    );
  }
}
