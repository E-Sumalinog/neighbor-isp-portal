CREATE TYPE "PaymentAttemptStatus" AS ENUM (
  'CREATING',
  'PENDING',
  'COMPLETED',
  'FAILED'
);

ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PAYMENT_LINK_CREATED';

CREATE UNIQUE INDEX "Invoice_organizationId_id_key"
  ON "Invoice"("organizationId", "id");

CREATE TABLE "PaymentAttempt" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'GCASH_MANUAL',
  "publicTokenHash" TEXT,
  "paymentUrl" TEXT,
  "amount" DECIMAL(10,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'PHP',
  "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'CREATING',
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentAttempt_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PaymentAttempt_organizationId_invoiceId_fkey"
    FOREIGN KEY ("organizationId", "invoiceId")
    REFERENCES "Invoice"("organizationId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PaymentAttempt_publicTokenHash_key"
  ON "PaymentAttempt"("publicTokenHash");
CREATE INDEX "PaymentAttempt_organizationId_invoiceId_status_idx"
  ON "PaymentAttempt"("organizationId", "invoiceId", "status");
