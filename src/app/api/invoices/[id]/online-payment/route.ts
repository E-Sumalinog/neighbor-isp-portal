import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createManualPaymentToken } from "@/lib/manual-gcash";
import { prisma } from "@/lib/prisma";
import { queueNotification } from "@/lib/notifications";
import { writeAuditLog } from "@/lib/audit";
import { actorFromHeaders, organizationIdFromHeaders } from "@/lib/tenant";

function applicationBaseUrl(): string | null {
  const configured = process.env.APP_BASE_URL?.trim();
  if (!configured) return null;

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    return null;
  }

  if (
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname))) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return null;
  }
  return url.toString().replace(/\/$/, "");
}

function isMissingPaymentTable(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2021"
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const { id } = await context.params;
    const configuredOrganizationId =
      process.env.GCASH_ORGANIZATION_ID?.trim();
    if (!configuredOrganizationId) {
      return NextResponse.json(
        { error: "GCASH_ORGANIZATION_ID is not configured" },
        { status: 503 }
      );
    }
    if (organizationId !== configuredOrganizationId) {
      return NextResponse.json(
        { error: "Manual GCash payments are not configured for this organization" },
        { status: 403 }
      );
    }

    const baseUrl = applicationBaseUrl();
    if (!baseUrl) {
      return NextResponse.json(
        { error: "Set APP_BASE_URL to create a shareable payment link" },
        { status: 503 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const lockedInvoices = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "Invoice"
        WHERE "id" = ${id} AND "organizationId" = ${organizationId}
        FOR UPDATE
      `;
      if (lockedInvoices.length === 0) return { kind: "not_found" as const };

      const invoice = await tx.invoice.findFirst({
        where: { id, organizationId },
        include: { client: true },
      });
      if (!invoice) return { kind: "not_found" as const };
      if (invoice.status !== "UNPAID" && invoice.status !== "PAST_DUE") {
        return { kind: "not_payable" as const };
      }

      const existing = await tx.paymentAttempt.findFirst({
        where: {
          organizationId,
          invoiceId: invoice.id,
          provider: "GCASH_MANUAL",
          status: "PENDING",
        },
        orderBy: { createdAt: "desc" },
      });
      if (existing?.paymentUrl) {
        return {
          kind: "existing" as const,
          paymentUrl: existing.paymentUrl,
        };
      }

      const { token, tokenHash } = createManualPaymentToken();
      const paymentUrl = `${baseUrl}/pay/${token}`;
      const attempt = await tx.paymentAttempt.create({
        data: {
          organizationId,
          invoiceId: invoice.id,
          provider: "GCASH_MANUAL",
          publicTokenHash: tokenHash,
          paymentUrl,
          amount: invoice.amount,
          currency: "PHP",
          status: "PENDING",
        },
      });

      const paymentMessage =
        `Please pay invoice ${invoice.invoiceNumber} (${invoice.billingMonth}) ` +
        `for PHP ${invoice.amount.toString()} using the GCash QR at ${paymentUrl}. ` +
        `Include the invoice number as a reference if available. Payment is confirmed ` +
        `only after your ISP verifies the transfer. Keep your transaction reference.`;
      const queuedNotifications = await queueNotification(
        {
          organizationId,
          telegramChatId: invoice.client.telegramChatId,
          email: invoice.client.email,
          phone: invoice.client.phone,
          text: paymentMessage,
        },
        tx
      );
      await writeAuditLog(
        {
          action: "PAYMENT_LINK_CREATED",
          entityType: "PaymentAttempt",
          entityId: attempt.id,
          organizationId,
          actor: actorFromHeaders(request.headers),
          details: {
            invoiceNumber: invoice.invoiceNumber,
            provider: "GCASH_MANUAL",
            queuedNotifications,
          },
        },
        tx
      );

      return {
        kind: "created" as const,
        paymentUrl,
        queuedNotifications,
      };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (result.kind === "not_payable") {
      return NextResponse.json(
        { error: "Only unpaid or past-due invoices can receive payment instructions" },
        { status: 409 }
      );
    }
    if (result.kind === "existing") {
      return NextResponse.json({
        paymentUrl: result.paymentUrl,
        queuedNotifications: 0,
        reused: true,
      });
    }

    revalidatePath("/");
    return NextResponse.json({ ...result, reused: false });
  } catch (error) {
    if (isMissingPaymentTable(error)) {
      return NextResponse.json(
        { error: "Apply the payment migration to enable GCash payment links" },
        { status: 503 }
      );
    }
    console.error("POST /api/invoices/[id]/online-payment error:", error);
    return NextResponse.json(
      { error: "Failed to create GCash payment instructions" },
      { status: 500 }
    );
  }
}
