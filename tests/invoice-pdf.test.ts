import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { createInvoicePdf } from "../src/lib/invoice-pdf";

test("generates a readable one-page PDF for an invoice", async () => {
  const bytes = await createInvoicePdf({
    invoiceNumber: "INV-202612-1001",
    billingMonth: "2026-12",
    amount: "799.00",
    status: "UNPAID",
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    dueDate: new Date("2026-12-10T23:59:59.000Z"),
    paidAt: null,
    paymentMethod: null,
    referenceNo: null,
    organization: { name: "Neighbor ISP" },
    client: {
      accountNumber: "1001",
      fullName: "Jose Rivera",
      address: "123 Main Street, Manila",
      phone: "09170000000",
      email: "jose@example.test",
      plan: {
        name: "Home 10",
        routerProfile: "home-10",
        downloadMbps: 10,
        uploadMbps: 5,
      },
    },
  });

  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  const document = await PDFDocument.load(bytes);
  assert.equal(document.getPageCount(), 1);
});
