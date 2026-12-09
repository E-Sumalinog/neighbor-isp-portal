import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const subscribers = await prisma.client.findMany({
      include: {
        plan: true,
        invoices: {
          orderBy: { dueDate: "desc" },
        },
      },
      orderBy: { accountNumber: "asc" },
    });

    return NextResponse.json({ subscribers });
  } catch (error) {
    console.error("GET /api/subscribers error:", error);
    return NextResponse.json(
      { error: "Failed to fetch subscribers" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      accountNumber,
      fullName,
      phone,
      telegramChatId,
      address,
      pppoeUsername,
      pppoePassword,
      billingDay = 1,
      gracePeriodDays = 7,
      planId,
      billingMonth,
      amount,
      dueDate,
    } = body;

    if (!accountNumber || !fullName || !pppoeUsername || !pppoePassword || !planId) {
      return NextResponse.json(
        {
          error:
            "accountNumber, fullName, pppoeUsername, pppoePassword, and planId are required",
        },
        { status: 400 }
      );
    }

    const plan = await prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const client = await tx.client.create({
        data: {
          accountNumber,
          fullName,
          phone: phone ?? null,
          telegramChatId: telegramChatId ?? null,
          address: address ?? null,
          pppoeUsername,
          pppoePassword,
          billingDay: Number(billingDay),
          gracePeriodDays: Number(gracePeriodDays),
          status: "ACTIVE",
          planId: plan.id,
        },
      });

      await tx.routerJob.create({
        data: {
          clientId: client.id,
          action: "PROVISION_PPPOE",
          payload: {
            pppoeUsername: client.pppoeUsername,
            routerProfile: plan.routerProfile,
          },
          status: "PENDING",
        },
      });

      let invoice = null;
      if (billingMonth && dueDate) {
        const invoiceAmount = amount ?? plan.monthlyPrice;
        const cleanYm = String(billingMonth).replace("-", "");
        const suffix =
          client.accountNumber.replace(/\D/g, "") ||
          Date.now().toString().slice(-4);

        invoice = await tx.invoice.create({
          data: {
            invoiceNumber: `INV-${cleanYm}-${suffix}`,
            clientId: client.id,
            billingMonth: String(billingMonth),
            amount: String(invoiceAmount),
            dueDate: new Date(dueDate),
            status: "UNPAID",
          },
        });
      }

      return { client, invoice };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("POST /api/subscribers error:", error);
    return NextResponse.json(
      { error: "Failed to create subscriber" },
      { status: 500 }
    );
  }
}