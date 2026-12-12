CREATE TYPE "TenantRole" AS ENUM ('ADMIN', 'VIEWER');
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ORGANIZATION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'TENANT_USER_CREATED';

CREATE TABLE "Organization" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

CREATE TABLE "TenantUser" (
  "id" TEXT NOT NULL,
  "username" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" "TenantRole" NOT NULL DEFAULT 'ADMIN',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "organizationId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TenantUser_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TenantUser_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TenantUser_username_key" ON "TenantUser"("username");
CREATE INDEX "TenantUser_organizationId_idx" ON "TenantUser"("organizationId");

INSERT INTO "Organization" ("id", "name", "slug", "updatedAt")
VALUES ('neighbor-isp-default', 'Neighbor ISP', 'neighbor-isp', CURRENT_TIMESTAMP);

ALTER TABLE "Plan" ADD COLUMN "organizationId" TEXT;
UPDATE "Plan" SET "organizationId" = 'neighbor-isp-default';
ALTER TABLE "Plan" ALTER COLUMN "organizationId" SET NOT NULL;
CREATE UNIQUE INDEX "Plan_organizationId_id_key" ON "Plan"("organizationId", "id");
CREATE INDEX "Plan_organizationId_idx" ON "Plan"("organizationId");
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Client" ADD COLUMN "organizationId" TEXT;
UPDATE "Client" SET "organizationId" = 'neighbor-isp-default';
ALTER TABLE "Client" ALTER COLUMN "organizationId" SET NOT NULL;
DROP INDEX IF EXISTS "Client_accountNumber_key";
DROP INDEX IF EXISTS "Client_pppoeUsername_key";
CREATE UNIQUE INDEX "Client_organizationId_accountNumber_key"
  ON "Client"("organizationId", "accountNumber");
CREATE UNIQUE INDEX "Client_organizationId_pppoeUsername_key"
  ON "Client"("organizationId", "pppoeUsername");
CREATE UNIQUE INDEX "Client_organizationId_id_key"
  ON "Client"("organizationId", "id");
CREATE INDEX "Client_organizationId_idx" ON "Client"("organizationId");
ALTER TABLE "Client" ADD CONSTRAINT "Client_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Client" DROP CONSTRAINT IF EXISTS "Client_planId_fkey";
ALTER TABLE "Client" ADD CONSTRAINT "Client_organizationId_planId_fkey"
  FOREIGN KEY ("organizationId", "planId")
  REFERENCES "Plan"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD COLUMN "organizationId" TEXT;
UPDATE "Invoice" AS invoice
SET "organizationId" = client."organizationId"
FROM "Client" AS client
WHERE invoice."clientId" = client."id";
ALTER TABLE "Invoice" ALTER COLUMN "organizationId" SET NOT NULL;
DROP INDEX IF EXISTS "Invoice_invoiceNumber_key";
CREATE UNIQUE INDEX "Invoice_organizationId_invoiceNumber_key"
  ON "Invoice"("organizationId", "invoiceNumber");
ALTER TABLE "Invoice" DROP CONSTRAINT IF EXISTS "Invoice_clientId_fkey";
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_organizationId_clientId_fkey"
  FOREIGN KEY ("organizationId", "clientId")
  REFERENCES "Client"("organizationId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "Invoice_organizationId_status_idx"
  ON "Invoice"("organizationId", "status");
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WanStatus" ADD COLUMN "organizationId" TEXT;
UPDATE "WanStatus" SET "organizationId" = 'neighbor-isp-default';
ALTER TABLE "WanStatus" ALTER COLUMN "organizationId" SET NOT NULL;
DROP INDEX IF EXISTS "WanStatus_ispName_key";
CREATE UNIQUE INDEX "WanStatus_organizationId_ispName_key"
  ON "WanStatus"("organizationId", "ispName");
CREATE UNIQUE INDEX "WanStatus_organizationId_interface_key"
  ON "WanStatus"("organizationId", "interface");
CREATE INDEX "WanStatus_organizationId_idx" ON "WanStatus"("organizationId");
ALTER TABLE "WanStatus" ADD CONSTRAINT "WanStatus_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditLog" ADD COLUMN "organizationId" TEXT;
UPDATE "AuditLog" SET "organizationId" = 'neighbor-isp-default';
CREATE INDEX "AuditLog_organizationId_createdAt_idx"
  ON "AuditLog"("organizationId", "createdAt");
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "NotificationOutbox" ADD COLUMN "organizationId" TEXT;
UPDATE "NotificationOutbox" SET "organizationId" = 'neighbor-isp-default';
ALTER TABLE "NotificationOutbox" ALTER COLUMN "organizationId" SET NOT NULL;
DROP INDEX IF EXISTS "NotificationOutbox_status_nextAttemptAt_idx";
CREATE INDEX "NotificationOutbox_organizationId_status_nextAttemptAt_idx"
  ON "NotificationOutbox"("organizationId", "status", "nextAttemptAt");
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
