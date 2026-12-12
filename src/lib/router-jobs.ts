import { randomUUID } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client";
import type { JobAction, JobStatus } from "../../generated/prisma/enums";

type RouterJobTransaction = Prisma.TransactionClient;

export async function enqueueRouterJob(
  tx: RouterJobTransaction,
  input: {
    clientId: string;
    action: JobAction;
    payload: Prisma.InputJsonValue;
  }
): Promise<{ id: string; status: JobStatus; created: boolean }> {
  const generatedId = randomUUID();
  const rows = await tx.$queryRaw<{ id: string; status: JobStatus }[]>`
    INSERT INTO "RouterJob" (
      "id", "clientId", "action", "payload", "status", "createdAt", "updatedAt"
    )
    VALUES (
      ${generatedId},
      ${input.clientId},
      ${input.action}::"JobAction",
      ${JSON.stringify(input.payload)}::jsonb,
      'PENDING'::"JobStatus",
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    )
    ON CONFLICT ("clientId", "action")
      WHERE "status" IN ('PENDING', 'PROCESSING', 'RUNNING')
    DO UPDATE SET
      "payload" = CASE
        WHEN "RouterJob"."status" = 'PENDING' THEN EXCLUDED."payload"
        ELSE "RouterJob"."payload"
      END,
      "updatedAt" = CASE
        WHEN "RouterJob"."status" = 'PENDING' THEN CURRENT_TIMESTAMP
        ELSE "RouterJob"."updatedAt"
      END
    RETURNING "id", "status"
  `;
  const job = rows[0];
  if (!job) {
    throw new Error("Router job enqueue returned no result");
  }

  return { ...job, created: job.id === generatedId };
}
