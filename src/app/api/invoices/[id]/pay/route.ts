import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { queueNotification } from "@/lib/notifications";
import { writeAuditLog } from "@/lib/audit";
import { enqueueRouterJob } from "@/lib/router-jobs";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const paymentMethod =
      typeof body.paymentMethod === "string" &&
      body.paymentMethod.trim()
        ? body.paymentMethod.trim()
        : "MANUAL";
    const referenceNo =
      typeof body.referenceNo === "string" && body.referenceNo.trim()
        ? body.referenceNo.trim()
        : null;

    const invoice = await prisma.invoice.findFirst({
      where: { id, organizationId },
      include: {
        client: {
          include: { plan: true },
        },
      },
    });

    if (!invoice) {
      return NextResponse.json(
        { error: "Invoice not found" },
        { status: 404 }
      );
    }
    if (invoice.status === "PAID") {
      return NextResponse.json(
        { error: "Invoice is already paid" },
        { status: 409 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedInvoice = await tx.invoice.update({
        where: { id },
        data: {
          status: "PAID",
          paidAt: new Date(),
          paymentMethod,
          referenceNo,
        },
      });

      const restoreRequired = invoice.client.status === "SUSPENDED";
      await tx.client.update({
        where: { id: invoice.clientId },
        data: { status: "ACTIVE" },
      });

      let restoreJob = null;
      if (restoreRequired) {
        restoreJob = await enqueueRouterJob(tx, {
          clientId: invoice.clientId,
          action: "RESTORE_CLIENT",
          payload: {
            pppoeUsername: invoice.client.pppoeUsername,
            pppoePassword: invoice.client.pppoePassword,
            routerProfile: invoice.client.plan.routerProfile,
            invoiceNumber: invoice.invoiceNumber,
            reason: "PAYMENT_RECEIVED",
          },
        });
      }

      return { invoice: updatedInvoice, restoreJob };
    });

    const queuedNotifications = await queueNotification({
      organizationId,
      telegramChatId: invoice.client.telegramChatId,
      email: invoice.client.email,
      phone: invoice.client.phone,
      text: `Payment received for ${invoice.invoiceNumber}. Account ${invoice.client.accountNumber} is active.`,
    });
    await writeAuditLog({
      action: "INVOICE_PAID",
      entityType: "Invoice",
      entityId: invoice.id,
      organizationId,
      details: {
        invoiceNumber: invoice.invoiceNumber,
        paymentMethod,
        referenceNo,
        restoreJobQueued: Boolean(result.restoreJob),
      },
    });

    revalidatePath("/");
    revalidatePath("/subscribers");
    revalidatePath("/invoices");
    revalidatePath("/router-jobs");

    return NextResponse.json({
      ...result,
      queuedNotifications,
    });
  } catch (error) {
    console.error("POST /api/invoices/[id]/pay error:", error);
    return NextResponse.json(
      { error: "Failed to record payment" },
      { status: 500 }
    );
  }
}
