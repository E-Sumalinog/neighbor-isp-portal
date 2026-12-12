import { NextResponse } from "next/server";
import { currentManilaBillingMonth } from "@/lib/billing";
import {
  buildBillingCollectionReport,
  getRecentBillingMonths,
  isValidBillingMonth,
} from "@/lib/billing-reports";
import { prisma } from "@/lib/prisma";
import { organizationIdFromHeaders } from "@/lib/tenant";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const billingMonth =
      url.searchParams.get("month") ?? currentManilaBillingMonth();
    if (!isValidBillingMonth(billingMonth)) {
      return NextResponse.json(
        { error: "month must use YYYY-MM format" },
        { status: 400 }
      );
    }

    const organizationId = organizationIdFromHeaders(request.headers);
    const recentMonths = getRecentBillingMonths(billingMonth);
    const invoices = await prisma.invoice.findMany({
      where: {
        organizationId,
        OR: [
          {
            billingMonth: { in: recentMonths },
            status: { not: "VOID" },
          },
          {
            status: { in: ["UNPAID", "PAST_DUE"] },
          },
        ],
      },
      select: {
        billingMonth: true,
        amount: true,
        dueDate: true,
        status: true,
      },
    });

    const report = buildBillingCollectionReport(
      invoices.map((invoice) => ({
        ...invoice,
        amount: invoice.amount.toString(),
      })),
      billingMonth
    );
    return NextResponse.json({ report });
  } catch (error) {
    console.error("GET /api/reports/billing error:", error);
    return NextResponse.json(
      { error: "Failed to load billing report" },
      { status: 500 }
    );
  }
}
