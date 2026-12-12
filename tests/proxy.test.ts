import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { createSessionCookie } from "../src/lib/auth";
import { proxy } from "../src/proxy";

test("redirects a signed-in organization user away from login", () => {
  process.env.SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";
  const session = createSessionCookie("isp-admin", "ADMIN", "org-1");
  const request = new NextRequest("http://localhost/login?next=%2F", {
    headers: { cookie: `${session.name}=${session.value}` },
  });

  const response = proxy(request);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "http://localhost/");
});

test("redirects a signed-in platform owner to platform management", () => {
  process.env.SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";
  const session = createSessionCookie("owner", "PLATFORM_OWNER");
  const request = new NextRequest("http://localhost/login", {
    headers: { cookie: `${session.name}=${session.value}` },
  });

  const response = proxy(request);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "http://localhost/platform");
});
