import assert from "node:assert/strict";
import test from "node:test";
import {
  addManilaCalendarDays,
  buildSevenDayPaymentReminderText,
  buildDueDateForMonth,
  daysBetweenManilaDates,
  formatManilaDate,
} from "../src/lib/billing";

test("builds a Philippines end-of-day due date and clamps invalid billing days", () => {
  const leapMonth = buildDueDateForMonth("2028-02", 31);
  assert.equal(leapMonth.toISOString(), "2028-02-29T15:59:59.000Z");

  const fallback = buildDueDateForMonth("invalid", 0);
  assert.equal(fallback.toISOString(), "2026-12-01T15:59:59.000Z");
});

test("calculates due and grace dates using Philippine calendar days", () => {
  const sevenDaysBeforeDue = new Date("2026-12-24T02:00:00.000Z");
  const dueDate = buildDueDateForMonth("2026-12", 31);

  assert.equal(daysBetweenManilaDates(sevenDaysBeforeDue, dueDate), 7);
  assert.equal(
    daysBetweenManilaDates(
      new Date("2026-12-30T16:30:00.000Z"),
      dueDate
    ),
    0
  );
  assert.equal(formatManilaDate(addManilaCalendarDays(dueDate, 7)), "Jan 7, 2027");
});

test("builds the same seven-day reminder copy for billing and test previews", () => {
  assert.equal(
    buildSevenDayPaymentReminderText(
      "Sample Subscriber",
      "INV-001",
      "1,250.00",
      "Dec 19, 2026"
    ),
    "Hello Sample Subscriber,\n\nPayment reminder: invoice INV-001 for PHP 1,250.00 is due in 7 days, " +
      "on Dec 19, 2026. Please pay by the due date. If you have already paid, " +
      "please disregard this reminder."
  );
});
