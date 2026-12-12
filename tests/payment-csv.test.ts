import assert from "node:assert/strict";
import test from "node:test";
import {
  amountToCents,
  parsePaymentCsv,
  parsePaymentDate,
} from "../src/lib/payment-csv";

test("parses quoted CSV fields and maps optional reference numbers", () => {
  const rows = parsePaymentCsv(
    'invoiceNumber,amount,paidAt,paymentMethod,referenceNo\r\n"INV-1","799.00","2026-12-01T10:00:00Z","Bank, transfer","REF-""1"""\r\n'
  );
  assert.deepEqual(rows, [
    {
      rowNumber: 2,
      invoiceNumber: "INV-1",
      amount: "799.00",
      paidAt: "2026-12-01T10:00:00Z",
      paymentMethod: "Bank, transfer",
      referenceNo: 'REF-"1"',
    },
  ]);
});

test("rejects malformed rows and unsafe monetary values", () => {
  assert.throws(
    () => parsePaymentCsv("invoiceNumber,amount,paidAt,paymentMethod\nINV-1,12"),
    /wrong number of columns/
  );
  assert.throws(
    () =>
      parsePaymentCsv(
        'invoiceNumber,amount,paidAt,paymentMethod\nINV-"1,12,2026-12-01,bank'
      ),
    /quote in an unquoted field/
  );
  assert.equal(amountToCents("799.5"), 79950);
  assert.equal(amountToCents("799.999"), null);
  assert.equal(amountToCents("-10.00"), null);
});

test("validates payment dates without rejecting timezone offsets", () => {
  assert.equal(
    parsePaymentDate("2026-12-01T23:30:00-05:00")?.toISOString(),
    "2026-12-02T04:30:00.000Z"
  );
  assert.equal(parsePaymentDate("2026-02-31"), null);
  assert.equal(parsePaymentDate("December 1, 2026"), null);
});
