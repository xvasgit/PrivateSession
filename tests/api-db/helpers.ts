import { NextRequest } from "next/server";
import { getPrisma } from "../../lib/prisma";
import { fixtureActor, fixtureUser } from "../support/auth-fixtures";

/** Empties the *_test database in foreign-key order (guarded by setup.ts). */
export async function resetDatabase() {
  const db = getPrisma();
  await db.transcriptSegment.deleteMany();
  await db.meetingSession.deleteMany();
  await db.agendaTemplate.deleteMany();
  await db.session.deleteMany();
  await db.account.deleteMany();
  await db.user.deleteMany();
}

/** Creates a real synthetic user + session so the real verifyActor() passes. */
export async function createIdentity(role: "MEMBER" | "ADMIN") {
  const db = getPrisma();
  const user = await fixtureUser(db, role);
  const actor = await fixtureActor(db, user.id);
  return { user, actor };
}

export const BASE = "http://localhost:3000";

export const jsonRequest = (path: string, method: string, body: string) =>
  new NextRequest(`${BASE}${path}`, {
    method,
    body,
    headers: { "Content-Type": "application/json" },
  });

export const get = (path: string) => new NextRequest(`${BASE}${path}`);

export const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
