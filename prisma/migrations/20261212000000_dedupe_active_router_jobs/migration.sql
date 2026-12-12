WITH duplicate_jobs AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "clientId", "action"
      ORDER BY
        CASE "status"
          WHEN 'PROCESSING' THEN 0
          WHEN 'RUNNING' THEN 1
          ELSE 2
        END,
        "createdAt" ASC,
        "id" ASC
    ) AS job_rank
  FROM "RouterJob"
  WHERE "status" IN ('PENDING', 'PROCESSING', 'RUNNING')
)
UPDATE "RouterJob"
SET
  "status" = 'FAILED',
  "errorMessage" = 'Superseded while enforcing active-job deduplication.',
  "processedAt" = CURRENT_TIMESTAMP,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" IN (
  SELECT "id"
  FROM duplicate_jobs
  WHERE job_rank > 1
);

CREATE UNIQUE INDEX "RouterJob_one_active_action_per_client_idx"
  ON "RouterJob" ("clientId", "action")
  WHERE "status" IN ('PENDING', 'PROCESSING', 'RUNNING');
