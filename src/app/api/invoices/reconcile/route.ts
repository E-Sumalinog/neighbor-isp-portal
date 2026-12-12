import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { enqueueRouterJob } from "@/lib/router-jobs";
import { writeAuditLog } from "@/lib/audit";
import {
  amountToCents,
  parsePaymentCsv,
  parsePaymentDate,
} from "@/lib/payment-csv";
import { prisma } from "@/lib/prisma";
import { queueNotification } from "@/lib/notifications";
import { actorFromHeaders, organizationIdFromHeaders } from "@/lib/tenant";

type ImportResult = {
  rowNumber: number;
  invoiceNumber: string;
  status:
    | "ready"
    | "imported"
    | "already_paid"
    | "not_found"
    | "invalid"
    | "amount_mismatch"
    | "not_payable"
    | "duplicate_row"
    | "conflict";
  message: string;
};

export async function POST(request: Request) {
  try {
    const organizationId = organizationIdFromHeaders(request.headers);
    const mode = new URL(request.url).searchParams.get("mode") ?? "preview";
    if (mode !== "preview" && mode !== "import") {
      return NextResponse.json(
        { error: "mode must be preview or import" },
        { status: 400 }
      );
    }

    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 512_000) {
      return NextResponse.json({ error: "CSV exceeds the 500 KB limit" }, {
        status: 413,
      });
    }
    const csv = await request.text();
    if (Buffer.byteLength(csv, "utf8") > 512_000) {
      return NextResponse.json({ error: "CSV exceeds the 500 KB limit" }, {
        status: 413,
      });
    }

    let rows;
    try {
      rows = parsePaymentCsv(csv);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Invalid CSV" },
        { status: 400 }
      );
    }

    const invoiceNumbers = [
      ...new Set(rows.map((row) => row.invoiceNumber).filter(Boolean)),
    ];
    const invoices = invoiceNumbers.length
      ? await prisma.invoice.findMany({
          where: {
            organizationId,
            invoiceNumber: { in: invoiceNumbers },
          },
          include: {
            client: {
              include: { plan: true },
            },
          },
        })
      : [];
    const invoicesByNumber = new Map(
      invoices.map((invoice) => [invoice.invoiceNumber, invoice])
    );
    const seenInvoiceNumbers = new Set<string>();
    const results: ImportResult[] = [];
    let imported = 0;
    let alreadyPaid = 0;

    for (const row of rows) {
      if (!row.invoiceNumber) {
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: "",
          status: "invalid",
          message: "Invoice number is required.",
        });
        continue;
      }
      if (seenInvoiceNumbers.has(row.invoiceNumber)) {
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "duplicate_row",
          message: "This invoice appears more than once in the CSV.",
        });
        continue;
      }
      seenInvoiceNumbers.add(row.invoiceNumber);

      const invoice = invoicesByNumber.get(row.invoiceNumber);
      if (!invoice) {
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "not_found",
          message: "Invoice does not exist in this organization.",
        });
        continue;
      }

      const cents = amountToCents(row.amount);
      const paidAt = parsePaymentDate(row.paidAt);
      if (
        cents === null ||
        !paidAt ||
        !row.paymentMethod ||
        row.paymentMethod.length > 80 ||
        row.referenceNo.length > 120
      ) {
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "invalid",
          message: "Amount, ISO paidAt, payment method, or reference is invalid.",
        });
        continue;
      }
      if (cents !== amountToCents(invoice.amount.toString())) {
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "amount_mismatch",
          message: `CSV amount must exactly match ${invoice.amount.toString()}.`,
        });
        continue;
      }
      if (invoice.status === "PAID") {
        alreadyPaid += 1;
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "already_paid",
          message: "Invoice was already paid; no changes were made.",
        });
        continue;
      }
      if (invoice.status !== "UNPAID" && invoice.status !== "PAST_DUE") {
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "not_payable",
          message: `Invoice status ${invoice.status} cannot be reconciled.`,
        });
        continue;
      }
      if (mode === "preview") {
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "ready",
          message: "Exact invoice and amount match.",
        });
        continue;
      }

      const result = await prisma.$transaction(async (tx) => {
        const updated = await tx.invoice.updateMany({
          where: {
            id: invoice.id,
            organizationId,
            status: { in: ["UNPAID", "PAST_DUE"] },
          },
          data: {
            status: "PAID",
            paidAt,
            paymentMethod: row.paymentMethod,
            referenceNo: row.referenceNo || null,
          },
        });
        if (updated.count === 0) {
          const current = await tx.invoice.findFirst({
            where: { id: invoice.id, organizationId },
            select: { status: true },
          });
          return current?.status === "PAID" ? "already_paid" : "conflict";
        }

        if (invoice.client.status === "SUSPENDED") {
          await tx.client.update({
            where: { id: invoice.clientId },
            data: { status: "ACTIVE" },
          });
          await enqueueRouterJob(tx, {
            clientId: invoice.clientId,
            action: "RESTORE_CLIENT",
            payload: {
              pppoeUsername: invoice.client.pppoeUsername,
              pppoePassword: invoice.client.pppoePassword,
              routerProfile: invoice.client.plan.routerProfile,
              invoiceNumber: invoice.invoiceNumber,
              reason: "PAYMENT_RECONCILED",
            },
          });
        }
        await queueNotification(
          {
            organizationId,
            telegramChatId: invoice.client.telegramChatId,
            email: invoice.client.email,
            phone: invoice.client.phone,
            text: `Payment received for ${invoice.invoiceNumber}. Account ${invoice.client.accountNumber} is active.`,
          },
          tx
        );
        await writeAuditLog(
          {
            action: "INVOICE_PAID",
            entityType: "Invoice",
            entityId: invoice.id,
            organizationId,
            actor: actorFromHeaders(request.headers),
            details: {
              invoiceNumber: invoice.invoiceNumber,
              paymentMethod: row.paymentMethod,
              referenceNo: row.referenceNo || null,
              source: "CSV_RECONCILIATION",
            },
          },
          tx
        );
        return "imported";
      });

      if (result === "imported") {
        imported += 1;
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: "imported",
          message: "Payment recorded.",
        });
      } else {
        if (result === "already_paid") alreadyPaid += 1;
        results.push({
          rowNumber: row.rowNumber,
          invoiceNumber: row.invoiceNumber,
          status: result,
          message:
            result === "already_paid"
              ? "Invoice was paid by another request; no duplicate payment was recorded."
              : "Invoice changed during import; preview it again before retrying.",
        });
      }
    }

    if (mode === "import" && imported > 0) {
      revalidatePath("/");
      revalidatePath("/subscribers");
    }

    return NextResponse.json({
      mode,
      imported,
      alreadyPaid,
      rejected: results.filter(
        (result) => !["ready", "imported", "already_paid"].includes(result.status)
      ).length,
      results,
    });
  } catch (error) {
    console.error("POST /api/invoices/reconcile error:", error);
    return NextResponse.json(
      { error: "Failed to reconcile payments" },
      { status: 500 }
    );
  }
}
