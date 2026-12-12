ALTER TABLE "Client"
  ADD COLUMN IF NOT EXISTS "email" TEXT,
  ADD COLUMN IF NOT EXISTS "usagePeriod" TEXT;

CREATE INDEX IF NOT EXISTS "Client_usagePeriod_idx"
  ON "Client"("usagePeriod");
