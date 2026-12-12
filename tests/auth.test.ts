import assert from "node:assert/strict";
import test from "node:test";
import {
  createSessionCookie,
  hashPassword,
  verifyPassword,
  verifyCredentials,
  verifySessionCookie,
} from "../src/lib/auth";

test("creates and verifies a signed session", () => {
  process.env.SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";
  process.env.ADMIN_USERNAME = "operator";
  process.env.ADMIN_PASSWORD = "correct-password";

  const session = createSessionCookie("operator", "PLATFORM_OWNER");
  assert.equal(verifySessionCookie(session.value), true);
  assert.equal(verifySessionCookie(`${session.value}tampered`), false);
  assert.equal(
    verifyCredentials("operator", "correct-password"),
    "PLATFORM_OWNER"
  );
  assert.equal(verifyCredentials("operator", "wrong-password"), null);
});

test("tenant sessions require an organization and passwords are hashed", async () => {
  process.env.SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";
  const session = createSessionCookie("isp-admin", "ADMIN", "org-1");
  assert.equal(verifySessionCookie(session.value), true);
  assert.throws(() => createSessionCookie("isp-admin", "ADMIN"));

  const hash = await hashPassword("long-test-password");
  assert.notEqual(hash, "long-test-password");
  assert.equal(await verifyPassword("long-test-password", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
});

test("allows only administrators to mutate data", async () => {
  const { canPerformMutation } = await import("../src/lib/auth");
  assert.equal(canPerformMutation("ADMIN"), true);
  assert.equal(canPerformMutation("VIEWER"), false);
});

test("rejects a malformed session", () => {
  process.env.SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";
  assert.equal(verifySessionCookie("invalid"), false);
  assert.equal(verifySessionCookie(undefined), false);
});
