import "server-only";
import { AccessDenied } from "../auth/authorization";
import { readIdentity } from "../auth/session.server";
import { problem } from "./problem";

/** Enforces an active authenticated Better Auth actor for API v1 Route Handlers. */
export async function requireApiActor(instance: string) {
  const identity = await readIdentity();
  if (!identity) {
    return {
      ok: false as const,
      response: problem(401, "Unauthorized", {
        detail: "Authentication is required to access this resource.",
        instance,
      }),
    };
  }
  if (identity.user.mustChangePassword) {
    return {
      ok: false as const,
      response: problem(403, "Forbidden", {
        detail: "Change your initial password before accessing the API.",
        instance,
      }),
    };
  }
  return { ok: true as const, actor: identity.actor };
}

export function isAccessDenied(error: unknown): boolean {
  return (
    error instanceof AccessDenied ||
    Boolean(
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === "ACCESS_DENIED",
    )
  );
}
