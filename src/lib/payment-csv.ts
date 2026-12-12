export type PaymentCsvRow = {
  rowNumber: number;
  invoiceNumber: string;
  amount: string;
  paidAt: string;
  paymentMethod: string;
  referenceNo: string;
};

const REQUIRED_HEADERS = [
  "invoiceNumber",
  "amount",
  "paidAt",
  "paymentMethod",
] as const;

function parseRecords(source: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"' && field.length === 0 && !quoteClosed) {
      quoted = true;
    } else if (character === '"') {
      throw new Error("CSV contains a quote in an unquoted field");
    } else if (character === ",") {
      record.push(field);
      field = "";
      quoteClosed = false;
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      record.push(field);
      if (record.some((value) => value.trim() !== "")) records.push(record);
      if (records.length > 1001) {
        throw new Error("CSV exceeds the 1000-row import limit");
      }
      record = [];
      field = "";
      quoteClosed = false;
    } else if (quoteClosed && character.trim() !== "") {
      throw new Error("Unexpected text after a quoted CSV field");
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quoted field");
  record.push(field);
  if (record.some((value) => value.trim() !== "")) records.push(record);
  if (records.length > 1001) {
    throw new Error("CSV exceeds the 1000-row import limit");
  }
  return records;
}

export function parsePaymentCsv(source: string): PaymentCsvRow[] {
  const records = parseRecords(source.replace(/^\uFEFF/, ""));
  if (records.length < 2) {
    throw new Error("CSV must include a header and at least one payment row");
  }

  const headers = records[0].map((header) => header.trim());
  if (new Set(headers).size !== headers.length) {
    throw new Error("CSV contains duplicate column names");
  }
  for (const requiredHeader of REQUIRED_HEADERS) {
    if (!headers.includes(requiredHeader)) {
      throw new Error(`CSV is missing the '${requiredHeader}' column`);
    }
  }

  const indexFor = (header: string) => headers.indexOf(header);
  return records.slice(1).map((cells, index) => {
    if (cells.length !== headers.length) {
      throw new Error(`CSV row ${index + 2} has the wrong number of columns`);
    }
    return {
      rowNumber: index + 2,
      invoiceNumber: cells[indexFor("invoiceNumber")].trim(),
      amount: cells[indexFor("amount")].trim(),
      paidAt: cells[indexFor("paidAt")].trim(),
      paymentMethod: cells[indexFor("paymentMethod")].trim(),
      referenceNo:
        indexFor("referenceNo") < 0
          ? ""
          : cells[indexFor("referenceNo")].trim(),
    };
  });
}

export function amountToCents(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function parsePaymentDate(value: string): Date | null {
  if (
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(
      value
    )
  ) {
    return null;
  }
  const datePart = value.slice(0, 10);
  const calendarDate = new Date(`${datePart}T00:00:00.000Z`);
  const date = new Date(value);
  if (
    Number.isNaN(date.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== datePart
  ) {
    return null;
  }
  return date;
}
