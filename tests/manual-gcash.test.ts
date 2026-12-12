import assert from "node:assert/strict";
import test from "node:test";
import {
  createManualPaymentToken,
  hashManualPaymentToken,
} from "../src/lib/manual-gcash";

test("creates unguessable links with only a hash suitable for database storage", () => {
  const first = createManualPaymentToken();
  const second = createManualPaymentToken();

  assert.match(first.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(first.tokenHash, hashManualPaymentToken(first.token));
  assert.notEqual(first.tokenHash, first.token);
  assert.notEqual(first.token, second.token);
});

test("rejects malformed public payment tokens", () => {
  assert.equal(hashManualPaymentToken("invoice-123"), null);
});
