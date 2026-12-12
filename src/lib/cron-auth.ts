import { timingSafeEqual } from "node:crypto";

export type CronAuthResult = "authorized" | "missing-secret" | "invalid";

export function verifyCronAuthorization(request: Request): CronAuthResult {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) return "missing-secret";

  const suppliedSecret =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const expected = Buffer.from(expectedSecret);
  const supplied = Buffer.from(suppliedSecret);
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  ) {
    return "invalid";
  }
  return "authorized";
}
