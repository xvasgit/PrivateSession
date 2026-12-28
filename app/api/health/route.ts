import { connection } from "next/server";
import { NO_STORE_HEADERS } from "../../../lib/api/problem";
import { getPrisma } from "../../../lib/prisma";

/**
 * Module 13: readiness for Docker Compose, the hosting platform and smoke tests.
 * Public, so it says only whether the database answers, never why it does not.
 */
export async function GET() {
  await connection(); // per request: a prerendered "ok" would prove nothing
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return Response.json(
      { status: "ok", waktu: new Date().toISOString() },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    // The name only: Prisma messages can contain the host and database name.
    console.error("health: database unreachable", (error as Error).name);
    return Response.json(
      { status: "gagal", komponen: "database" },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
