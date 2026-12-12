export function organizationIdFromHeaders(headers: Headers): string {
  const organizationId = headers.get("x-organization-id");
  if (!organizationId) {
    throw new Error("Authenticated organization context is missing");
  }
  return organizationId;
}

export function actorFromHeaders(headers: Headers): string {
  return headers.get("x-auth-user") ?? "admin";
}
