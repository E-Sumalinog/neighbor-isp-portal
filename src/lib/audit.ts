import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../generated/prisma/client";

type AuditAction =
  | "SUBSCRIBER_CREATED"
  | "SUBSCRIBER_UPDATED"
  | "SUBSCRIBER_DELETED"
  | "INVOICE_CREATED"
  | "INVOICE_PAID"
  | "PAYMENT_LINK_CREATED"
  | "PLAN_CREATED"
  | "PLAN_UPDATED"
  | "PLAN_DELETED"
  | "ROUTER_JOB_QUEUED"
  | "ROUTER_JOB_RETRIED"
  | "BILLING_AUTOMATION_RUN"
  | "LOGIN"
  | "LOGOUT"
  | "ORGANIZATION_CREATED"
  | "TENANT_USER_CREATED";

type AuditDb = Pick<Prisma.TransactionClient, "auditLog">;

export async function writeAuditLog({
  action,
  entityType,
  entityId,
  actor = "admin",
  details,
  organizationId,
}: {
  action: AuditAction;
  entityType: string;
  entityId?: string;
  actor?: string;
  organizationId?: string | null;
  details?: Record<string, unknown>;
}, db: AuditDb = prisma) {
  await db.auditLog.create({
    data: {
      organizationId,
      action,
      entityType,
      entityId,
      actor,
      details: details as Prisma.InputJsonValue | undefined,
    },
  });
}
