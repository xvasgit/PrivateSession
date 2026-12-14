import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { readIdentity } from "./auth/session.server";
import { peranDari, type Pengguna } from "./otorisasi";

/**
 * Data Access Layer: the only place pages, Server Actions and Route Handlers
 * get identity from. readIdentity() validates the Better Auth database session
 * (never just the cookie) and rejects disabled accounts.
 *
 * React cache() dedupes the read within one render. It has no effect in
 * Server Actions and Route Handlers, which read the session again every call.
 */
export const ambilSesi = cache(async (): Promise<Pengguna | null> => {
  const identity = await readIdentity();
  if (!identity) return null;
  return {
    id: identity.user.id,
    peran: peranDari(identity.user.role),
    sesiId: identity.actor.sessionId,
    wajibGantiSandi: identity.user.mustChangePassword,
  };
});

/** For pages: guests go to sign-in; initial passwords must be replaced first. */
export async function sesiWajib(): Promise<Pengguna> {
  const p = await ambilSesi();
  if (!p) redirect("/sign-in/");
  if (p.wajibGantiSandi) redirect("/account/change-password/");
  return p;
}
