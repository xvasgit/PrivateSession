import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./server";
import { getPrisma } from "../prisma";
import type { Actor } from "./authorization";

export async function readIdentity() {
  try {
    const session = await getAuth().api.getSession({
      headers: await headers(),
      query: { disableCookieCache: true },
    });
    if (!session) return null;
    const user = await getPrisma().user.findUnique({
      where: { id: session.user.id },
    });
    if (
      !user ||
      user.status !== "ACTIVE" ||
      !["MEMBER", "ADMIN"].includes(user.role)
    )
      return null;
    return {
      user,
      actor: { userId: user.id, sessionId: session.session.id } satisfies Actor,
    };
  } catch {
    return null;
  }
}
export async function requireIdentity() {
  const identity = await readIdentity();
  if (!identity) redirect("/sign-in/");
  return identity;
}
