CREATE TYPE "AuditAction" AS ENUM (
  'SUBSCRIBER_CREATED',
  'SUBSCRIBER_UPDATED',
  'SUBSCRIBER_DELETED',
  'INVOICE_CREATED',
  'INVOICE_PAID',
  'PLAN_CREATED',
  'PLAN_UPDATED',
  'PLAN_DELETED',
  'ROUTER_JOB_QUEUED',
  'ROUTER_JOB_RETRIED',
  'BILLING_AUTOMATION_RUN',
  'LOGIN',
  'LOGOUT'
);

CREATE TYPE "NotificationStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'SENT',
  'FAILED'
);

CREATE TABLE "AuditLog" (
  "id" TEXT NOT NULL,
  "action" "AuditAction" NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "actor" TEXT NOT NULL DEFAULT 'admin',
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE INDEX "AuditLog_entityType_entityId_idx"
  ON "AuditLog"("entityType", "entityId");

CREATE TABLE "NotificationOutbox" (
  "id" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "recipient" TEXT,
  "subject" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "sentAt" TIMESTAMP(3),
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationOutbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "NotificationOutbox_status_nextAttemptAt_idx"
  ON "NotificationOutbox"("status", "nextAttemptAt");
