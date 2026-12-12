const manilaDateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function manilaDayNumber(date: Date): number {
  const parts = manilaDateParts.formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function daysBetweenManilaDates(from: Date, to: Date): number {
  return manilaDayNumber(to) - manilaDayNumber(from);
}

export function addManilaCalendarDays(date: Date, days: number): Date {
  const parts = manilaDateParts.formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return new Date(Date.UTC(year, month - 1, day + days, 12));
}

export function formatManilaDate(date: Date): string {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function currentManilaBillingMonth(date = new Date()): string {
  const parts = manilaDateParts.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  if (!year || !month) {
    throw new Error("Unable to determine the current billing month");
  }
  return `${year}-${month}`;
}

export function buildSevenDayPaymentReminderText(
  subscriberName: string,
  invoiceNumber: string,
  amount: string,
  dueDate: string
): string {
  return (
    `Hello ${subscriberName},\n\n` +
    `Payment reminder: invoice ${invoiceNumber} for PHP ${amount} ` +
    `is due in 7 days, on ${dueDate}. Please pay by the due date. ` +
    `If you have already paid, please disregard this reminder.`
  );
}

export function buildDueDateForMonth(
  billingMonth: string,
  billingDay: number
): Date {
  const [yearPart, monthPart] = billingMonth.split("-");
  const year = Number(yearPart);
  const month = Number(monthPart);
  const safeYear = Number.isInteger(year) && year > 0 ? year : 2026;
  const safeMonth = Number.isInteger(month) && month >= 1 && month <= 12
    ? month
    : 12;
  const lastDay = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
  const safeDay = Math.min(
    Math.max(Number.isFinite(billingDay) ? Math.trunc(billingDay) : 15, 1),
    lastDay
  );
  return new Date(Date.UTC(safeYear, safeMonth - 1, safeDay, 15, 59, 59));
}
