import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type InvoicePdfData = {
  invoiceNumber: string;
  billingMonth: string;
  amount: string;
  status: string;
  createdAt: Date;
  dueDate: Date;
  paidAt: Date | null;
  paymentMethod: string | null;
  referenceNo: string | null;
  organization: { name: string };
  client: {
    accountNumber: string;
    fullName: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    plan: {
      name: string;
      routerProfile: string;
      downloadMbps: number;
      uploadMbps: number;
    };
  };
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;

function printableText(value: string | null | undefined): string {
  if (!value) return "-";
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\s+/g, " ")
    .trim();
}

function fitText(
  value: string | null | undefined,
  font: PDFFont,
  size: number,
  maxWidth: number
): string {
  const text = printableText(value);
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let shortened = text;
  while (shortened.length > 1 && font.widthOfTextAtSize(`${shortened}...`, size) > maxWidth) {
    shortened = shortened.slice(0, -1);
  }
  return `${shortened}...`;
}

function wrapText(
  value: string | null | undefined,
  font: PDFFont,
  size: number,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = printableText(value).split(" ");
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = fitText(word, font, size, maxWidth);
    }
    if (lines.length === maxLines) break;
  }

  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    lines[maxLines - 1] = fitText(`${lines[maxLines - 1]}...`, font, size, maxWidth);
  }
  return lines;
}

function drawField(
  page: PDFPage,
  label: string,
  value: string | null | undefined,
  x: number,
  y: number,
  font: PDFFont,
  bold: PDFFont,
  width: number
) {
  page.drawText(label.toUpperCase(), {
    x,
    y,
    size: 8,
    font: bold,
    color: rgb(0.39, 0.45, 0.55),
  });
  page.drawText(fitText(value, font, 10, width), {
    x,
    y: y - 16,
    size: 10,
    font,
    color: rgb(0.12, 0.16, 0.23),
  });
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-PH", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}

export async function createInvoicePdf(
  invoice: InvoicePdfData
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle(`Invoice ${printableText(invoice.invoiceNumber)}`);
  document.setSubject(`Billing invoice for ${invoice.billingMonth}`);
  document.setCreator("Neighbor ISP Portal");

  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.04, 0.09, 0.19);
  const blue = rgb(0.12, 0.38, 0.92);
  const muted = rgb(0.39, 0.45, 0.55);
  const ink = rgb(0.12, 0.16, 0.23);
  const pale = rgb(0.95, 0.97, 0.99);

  page.drawRectangle({
    x: 0,
    y: 700,
    width: PAGE_WIDTH,
    height: 141.89,
    color: navy,
  });
  page.drawRectangle({
    x: 0,
    y: 695,
    width: PAGE_WIDTH,
    height: 5,
    color: blue,
  });
  page.drawText(fitText(invoice.organization.name, bold, 21, 285), {
    x: MARGIN,
    y: 792,
    size: 21,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText("INTERNET SERVICE INVOICE", {
    x: MARGIN,
    y: 768,
    size: 9,
    font: regular,
    color: rgb(0.75, 0.81, 0.91),
  });
  page.drawText("INVOICE", {
    x: 390,
    y: 790,
    size: 24,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(fitText(invoice.invoiceNumber, regular, 10, 155), {
    x: 390,
    y: 769,
    size: 10,
    font: regular,
    color: rgb(0.84, 0.88, 0.95),
  });

  const statusColor =
    invoice.status === "PAID"
      ? rgb(0.08, 0.55, 0.36)
      : invoice.status === "PAST_DUE"
        ? rgb(0.72, 0.18, 0.2)
        : rgb(0.19, 0.34, 0.54);
  page.drawRectangle({
    x: 390,
    y: 730,
    width: 92,
    height: 22,
    color: statusColor,
  });
  page.drawText(fitText(invoice.status, bold, 8, 74), {
    x: 399,
    y: 737,
    size: 8,
    font: bold,
    color: rgb(1, 1, 1),
  });

  page.drawText("BILL TO", {
    x: MARGIN,
    y: 650,
    size: 9,
    font: bold,
    color: blue,
  });
  page.drawText("INVOICE DETAILS", {
    x: 320,
    y: 650,
    size: 9,
    font: bold,
    color: blue,
  });

  page.drawText(fitText(invoice.client.fullName, bold, 14, 220), {
    x: MARGIN,
    y: 627,
    size: 14,
    font: bold,
    color: ink,
  });
  page.drawText(
    `Account: ${fitText(invoice.client.accountNumber, regular, 9, 180)}`,
    {
      x: MARGIN,
      y: 608,
      size: 9,
      font: regular,
      color: muted,
    }
  );
  const addressLines = wrapText(invoice.client.address, regular, 9, 220, 2);
  addressLines.forEach((line, index) => {
    page.drawText(line, {
      x: MARGIN,
      y: 590 - index * 13,
      size: 9,
      font: regular,
      color: muted,
    });
  });
  page.drawText(
    `Phone: ${fitText(invoice.client.phone, regular, 9, 190)}`,
    {
      x: MARGIN,
      y: 560 - Math.max(0, addressLines.length - 1) * 13,
      size: 9,
      font: regular,
      color: muted,
    }
  );
  page.drawText(
    `Email: ${fitText(invoice.client.email, regular, 9, 190)}`,
    {
      x: MARGIN,
      y: 546 - Math.max(0, addressLines.length - 1) * 13,
      size: 9,
      font: regular,
      color: muted,
    }
  );

  drawField(page, "Invoice number", invoice.invoiceNumber, 320, 627, regular, bold, 220);
  drawField(page, "Billing period", invoice.billingMonth, 320, 590, regular, bold, 220);
  drawField(page, "Issued", formatDate(invoice.createdAt), 320, 553, regular, bold, 220);
  drawField(page, "Due date", formatDate(invoice.dueDate), 320, 516, regular, bold, 220);

  page.drawRectangle({
    x: MARGIN,
    y: 462,
    width: PAGE_WIDTH - MARGIN * 2,
    height: 29,
    color: pale,
  });
  page.drawText("DESCRIPTION", {
    x: MARGIN + 12,
    y: 472,
    size: 8,
    font: bold,
    color: muted,
  });
  page.drawText("BILLING PERIOD", {
    x: 358,
    y: 472,
    size: 8,
    font: bold,
    color: muted,
  });
  page.drawText("AMOUNT", {
    x: 477,
    y: 472,
    size: 8,
    font: bold,
    color: muted,
  });
  page.drawText(
    fitText(`Monthly Internet Service - ${invoice.client.plan.name}`, regular, 10, 285),
    {
      x: MARGIN + 12,
      y: 438,
      size: 10,
      font: regular,
      color: ink,
    }
  );
  page.drawText(
    fitText(
      `${invoice.client.plan.downloadMbps} Mbps down / ${invoice.client.plan.uploadMbps} Mbps up - ${invoice.client.plan.routerProfile}`,
      regular,
      8,
      280
    ),
    {
      x: MARGIN + 12,
      y: 423,
      size: 8,
      font: regular,
      color: muted,
    }
  );
  page.drawText(printableText(invoice.billingMonth), {
    x: 358,
    y: 438,
    size: 9,
    font: regular,
    color: ink,
  });
  page.drawText(`PHP ${invoice.amount}`, {
    x: 477,
    y: 438,
    size: 9,
    font: bold,
    color: ink,
  });
  page.drawLine({
    start: { x: MARGIN, y: 405 },
    end: { x: PAGE_WIDTH - MARGIN, y: 405 },
    thickness: 1,
    color: rgb(0.88, 0.9, 0.93),
  });

  page.drawText("PAYMENT INFORMATION", {
    x: MARGIN,
    y: 374,
    size: 9,
    font: bold,
    color: blue,
  });
  drawField(
    page,
    "Paid at",
    invoice.paidAt ? formatDate(invoice.paidAt) : "Not paid",
    MARGIN,
    351,
    regular,
    bold,
    170
  );
  drawField(
    page,
    "Payment method",
    invoice.paymentMethod,
    MARGIN,
    314,
    regular,
    bold,
    170
  );
  drawField(
    page,
    "Reference",
    invoice.referenceNo,
    MARGIN,
    277,
    regular,
    bold,
    170
  );

  page.drawLine({
    start: { x: 320, y: 374 },
    end: { x: PAGE_WIDTH - MARGIN, y: 374 },
    thickness: 1,
    color: rgb(0.88, 0.9, 0.93),
  });
  page.drawText("INVOICE TOTAL", {
    x: 320,
    y: 348,
    size: 10,
    font: bold,
    color: ink,
  });
  page.drawText(`PHP ${invoice.amount}`, {
    x: 422,
    y: 346,
    size: 13,
    font: bold,
    color: navy,
  });
  page.drawText(
    invoice.status === "PAID"
      ? "This invoice has been paid. Thank you."
      : "Please pay the full amount by the due date.",
    {
      x: 320,
      y: 324,
      size: 8,
      font: regular,
      color: muted,
    }
  );

  page.drawLine({
    start: { x: MARGIN, y: 92 },
    end: { x: PAGE_WIDTH - MARGIN, y: 92 },
    thickness: 1,
    color: rgb(0.88, 0.9, 0.93),
  });
  page.drawText(
    fitText(invoice.organization.name, bold, 9, 240),
    {
      x: MARGIN,
      y: 72,
      size: 9,
      font: bold,
      color: ink,
    }
  );
  page.drawText("Generated from the Neighbor ISP management portal.", {
    x: MARGIN,
    y: 56,
    size: 8,
    font: regular,
    color: muted,
  });
  page.drawText(`Generated ${formatDate(new Date())}`, {
    x: 390,
    y: 56,
    size: 8,
    font: regular,
    color: muted,
  });

  return document.save();
}
