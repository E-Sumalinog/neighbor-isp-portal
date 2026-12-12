import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config(); // Fallback to .env if present

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is missing in .env.local or .env");
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

type SeedRow = {
  accountNumber: string;
  fullName: string;
  phone: string | null;
  pppoeUsername: string;
  dueDate: string;
  billingMonth: string;
  billingDay: number;
  paid: boolean;
  paidAt: string | null;
  reminder7dSent: boolean;
  dueTodaySent: boolean;
  cutoffNoticeSent: boolean;
};

const SUBSCRIBERS: SeedRow[] = [
  {
    accountNumber: "NISP-001",
    fullName: "bakang",
    phone: "09974183278",
    pppoeUsername: "bakang",
    dueDate: "2026-11-04T23:59:59.000Z",
    billingMonth: "2026-11",
    billingDay: 4,
    paid: true,
    paidAt: "2026-11-18T07:08:00.000Z",
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-002",
    fullName: "joseph",
    phone: "09673746314",
    pppoeUsername: "joseph",
    dueDate: "2026-11-13T23:59:59.000Z",
    billingMonth: "2026-11",
    billingDay: 13,
    paid: true,
    paidAt: "2026-11-24T05:14:00.000Z",
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-003",
    fullName: "robot",
    phone: null,
    pppoeUsername: "robot",
    dueDate: "2026-11-03T23:59:59.000Z",
    billingMonth: "2026-11",
    billingDay: 3,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-004",
    fullName: "gerald",
    phone: "09206644374",
    pppoeUsername: "gerald",
    dueDate: "2026-11-15T23:59:59.000Z",
    billingMonth: "2026-11",
    billingDay: 15,
    paid: true,
    paidAt: "2026-11-24T05:14:00.000Z",
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-005",
    fullName: "pichie",
    phone: "09459642540",
    pppoeUsername: "pichie",
    dueDate: "2026-12-20T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 20,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-006",
    fullName: "clarissa",
    phone: "09150411307",
    pppoeUsername: "clarissa",
    dueDate: "2026-12-24T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 24,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-007",
    fullName: "jenalyn",
    phone: "09653872543",
    pppoeUsername: "jenalyn",
    dueDate: "2026-12-24T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 24,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-008",
    fullName: "charles",
    phone: "09152629490",
    pppoeUsername: "charles",
    dueDate: "2026-12-27T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 27,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-009",
    fullName: "erika",
    phone: "09226835135",
    pppoeUsername: "erika",
    dueDate: "2026-12-30T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 30,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-010",
    fullName: "may",
    phone: "09333933068",
    pppoeUsername: "may",
    dueDate: "2026-12-30T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 30,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-011",
    fullName: "sherel",
    phone: "09534972105",
    pppoeUsername: "sherel",
    dueDate: "2026-12-30T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 30,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
  {
    accountNumber: "NISP-012",
    fullName: "tata",
    phone: "09068562816",
    pppoeUsername: "tata",
    dueDate: "2026-12-30T23:59:59.000Z",
    billingMonth: "2026-12",
    billingDay: 30,
    paid: false,
    paidAt: null,
    reminder7dSent: true,
    dueTodaySent: true,
    cutoffNoticeSent: true,
  },
];

async function main() {
  const organization = await prisma.organization.upsert({
    where: { slug: "neighbor-isp" },
    update: {},
    create: {
      id: "neighbor-isp-default",
      name: "Neighbor ISP",
      slug: "neighbor-isp",
    },
  });

  const defaultPlan = await prisma.plan.upsert({
    where: { id: "plan-default" },
    update: {},
    create: {
      id: "plan-default",
      organizationId: organization.id,
      name: "Standard Subscriber Plan",
      downloadMbps: 0,
      uploadMbps: 0,
      routerProfile: "default",
      monthlyPrice: "0.00",
    },
  });

  for (let i = 0; i < SUBSCRIBERS.length; i++) {
    const row = SUBSCRIBERS[i];
    const client = await prisma.client.upsert({
      where: {
        organizationId_accountNumber: {
          organizationId: organization.id,
          accountNumber: row.accountNumber,
        },
      },
      update: {
        fullName: row.fullName,
        phone: row.phone,
        pppoeUsername: row.pppoeUsername,
        billingDay: row.billingDay,
        status: row.paid ? "ACTIVE" : "PAST_DUE",
        planId: defaultPlan.id,
      },
      create: {
        organizationId: organization.id,
        accountNumber: row.accountNumber,
        fullName: row.fullName,
        phone: row.phone,
        pppoeUsername: row.pppoeUsername,
        pppoePassword: "changeme123",
        billingDay: row.billingDay,
        gracePeriodDays: 7,
        status: row.paid ? "ACTIVE" : "PAST_DUE",
        isOnline: false,
        planId: defaultPlan.id,
      },
    });

    const seq = String(i + 1).padStart(3, "0");
    const ym = row.billingMonth.replace("-", "");

    await prisma.invoice.upsert({
      where: {
        clientId_billingMonth: {
          clientId: client.id,
          billingMonth: row.billingMonth,
        },
      },
      update: {
        amount: "0.00",
        dueDate: new Date(row.dueDate),
        status: row.paid ? "PAID" : "UNPAID",
        reminder7dSent: row.reminder7dSent,
        dueTodaySent: row.dueTodaySent,
        cutoffNoticeSent: row.cutoffNoticeSent,
        paidAt: row.paidAt ? new Date(row.paidAt) : null,
      },
      create: {
        organizationId: organization.id,
        invoiceNumber: `INV-${ym}-${seq}`,
        clientId: client.id,
        billingMonth: row.billingMonth,
        amount: "0.00",
        dueDate: new Date(row.dueDate),
        status: row.paid ? "PAID" : "UNPAID",
        reminder7dSent: row.reminder7dSent,
        dueTodaySent: row.dueTodaySent,
        cutoffNoticeSent: row.cutoffNoticeSent,
        paidAt: row.paidAt ? new Date(row.paidAt) : null,
      },
    });
  }

  console.log(`Seeded ${SUBSCRIBERS.length} subscribers and invoices.`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });