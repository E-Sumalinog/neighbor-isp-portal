import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBillingCollectionReport,
  getRecentBillingMonths,
} from "../src/lib/billing-reports";
import { currentManilaBillingMonth } from "../src/lib/billing";

test("uses Manila time for the current billing month", () => {
  assert.equal(
    currentManilaBillingMonth(new Date("2026-12-31T16:30:00.000Z")),
    "2027-01"
  );
});

test("builds six billing periods across a year boundary", () => {
  assert.deepEqual(getRecentBillingMonths("2027-02"), [
    "2026-09",
    "2026-10",
    "2026-11",
    "2026-12",
    "2027-01",
    "2027-02",
  ]);
});

test("summarizes cycle collections and overdue aging without counting void invoices", () => {
  const report = buildBillingCollectionReport(
    [
      {
        billingMonth: "2026-12",
        amount: "100.25",
        dueDate: "2026-12-20T15:59:59.000Z",
        status: "PAID",
      },
      {
        billingMonth: "2026-12",
        amount: "200.00",
        dueDate: "2026-12-10T15:59:59.000Z",
        status: "PAST_DUE",
      },
      {
        billingMonth: "2026-12",
        amount: "50.00",
        dueDate: "2026-12-11T15:59:59.000Z",
        status: "PENDING_VERIFICATION",
      },
      {
        billingMonth: "2026-12",
        amount: "500.00",
        dueDate: "2026-12-01T15:59:59.000Z",
        status: "VOID",
      },
      {
        billingMonth: "2026-11",
        amount: "75.00",
        dueDate: "2026-12-04T15:59:59.000Z",
        status: "UNPAID",
      },
    ],
    "2026-12",
    new Date("2026-12-12T03:00:00.000Z")
  );

  assert.equal(report.invoiceCount, 3);
  assert.equal(report.billedAmount, 350.25);
  assert.equal(report.collectedAmount, 100.25);
  assert.equal(report.openAmount, 250);
  assert.equal(report.pendingVerificationAmount, 50);
  assert.equal(report.collectionRate, (10025 / 35025) * 100);
  assert.deepEqual(report.aging.map(({ count, amount }) => ({ count, amount })), [
    { count: 0, amount: 0 },
    { count: 1, amount: 200 },
    { count: 1, amount: 75 },
    { count: 0, amount: 0 },
  ]);
});

test("rejects malformed billing periods and negative invoice amounts", () => {
  assert.throws(() => getRecentBillingMonths("2026-13"), /YYYY-MM/);
  assert.throws(
    () =>
      buildBillingCollectionReport(
        [
          {
            billingMonth: "2026-12",
            amount: -1,
            dueDate: "2026-12-31T15:59:59.000Z",
            status: "UNPAID",
          },
        ],
        "2026-12"
      ),
    /non-negative/
  );
});
