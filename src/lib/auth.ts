import {
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import type { TenantRole } from "../../generated/prisma/enums";

const SESSION_COOKIE = "neighbor-isp-session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;
export type AuthRole = "PLATFORM_OWNER" | TenantRole;
export type AuthSession = {
  username: string;
  role: AuthRole;
  organizationId: string | null;
  expiresAt: number;
};

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET must be set to at least 32 characters"
    );
  }
  return secret;
}

function sign(value: string): string {
  return createHmac("sha256", getSessionSecret()).update(value).digest("base64url");
}

export function createSessionCookie(
  username: string,
  role: AuthRole,
  organizationId: string | null = null
): {
  name: string;
  value: string;
  maxAge: number;
} {
  if (
    (role === "PLATFORM_OWNER" && organizationId !== null) ||
    (role !== "PLATFORM_OWNER" && !organizationId)
  ) {
    throw new Error("Session role and organization do not match");
  }
  const payload = JSON.stringify({
    username,
    role,
    organizationId,
    expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
  const encoded = Buffer.from(payload).toString("base64url");
  return {
    name: SESSION_COOKIE,
    value: `${encoded}.${sign(encoded)}`,
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function readSessionCookie(value?: string): AuthSession | null {
  if (!value) return null;

  const separator = value.lastIndexOf(".");
  if (separator <= 0) return null;

  const encoded = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  const expected = sign(encoded);

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as {
      username?: unknown;
      role?: unknown;
      organizationId?: unknown;
      expiresAt?: unknown;
    };
    if (
      typeof payload.username === "string" &&
      payload.username.length > 0 &&
      (payload.role === "PLATFORM_OWNER" ||
        payload.role === "ADMIN" ||
        payload.role === "VIEWER") &&
      (payload.role === "PLATFORM_OWNER"
        ? payload.organizationId === null
        : typeof payload.organizationId === "string" &&
          payload.organizationId.length > 0) &&
      typeof payload.expiresAt === "number" &&
      payload.expiresAt > Date.now()
    ) {
      return {
        username: payload.username,
        role: payload.role as AuthRole,
        organizationId: payload.organizationId as string | null,
        expiresAt: payload.expiresAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function verifySessionCookie(value?: string): boolean {
  return readSessionCookie(value) !== null;
}

export function canPerformMutation(role: AuthRole): boolean {
  return role === "ADMIN";
}

function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length < 12) {
    throw new Error("Password must be at least 12 characters");
  }
  const salt = randomBytes(16);
  const derived = await derivePassword(password, salt);
  return `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyPassword(
  password: string,
  encoded: string
): Promise<boolean> {
  const [algorithm, saltValue, hashValue] = encoded.split("$");
  if (algorithm !== "scrypt" || !saltValue || !hashValue) return false;
  try {
    const salt = Buffer.from(saltValue, "base64url");
    const expected = Buffer.from(hashValue, "base64url");
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = await derivePassword(password, salt);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function credentialsMatch(
  username: string,
  password: string,
  expectedUsername?: string,
  expectedPassword?: string
): boolean {
  if (!expectedUsername || !expectedPassword) return false;
  const usernameBuffer = Buffer.from(username);
  const expectedUsernameBuffer = Buffer.from(expectedUsername);
  const passwordBuffer = Buffer.from(password);
  const expectedPasswordBuffer = Buffer.from(expectedPassword);
  return (
    usernameBuffer.length === expectedUsernameBuffer.length &&
    timingSafeEqual(usernameBuffer, expectedUsernameBuffer) &&
    passwordBuffer.length === expectedPasswordBuffer.length &&
    timingSafeEqual(passwordBuffer, expectedPasswordBuffer)
  );
}

export function verifyCredentials(
  username: string,
  password: string
): AuthRole | null {
  if (
    credentialsMatch(
      username,
      password,
      process.env.ADMIN_USERNAME?.trim(),
      process.env.ADMIN_PASSWORD
    )
  ) {
    return "PLATFORM_OWNER";
  }
  return null;
}

export function clearSessionCookie() {
  return {
    name: SESSION_COOKIE,
    value: "",
    maxAge: 0,
  };
}
