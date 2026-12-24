// Module 12: deterministic synthetic data for the E2E run. Test database only.
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../generated/prisma/client";
import { signInSchema } from "../lib/auth/schemas";
import { AKUN_UJI, MEETING_UJI } from "../tests/support/data-e2e";
import { muatEnvUji } from "../tests/support/env-uji";
import { seedAgendaTemplates } from "./data-awal";

async function main() {
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: muatEnvUji() }), // guarded: *_test
    log: [],
    errorFormat: "minimal",
  });
  try {
    const sandi = process.env.SANDI_UJI;
    for (const { email } of Object.values(AKUN_UJI))
      if (!signInSchema.safeParse({ email, password: sandi }).success)
        throw new Error("Set SANDI_UJI (12-128 characters) in .env.test.");

    // Also clears the login rate limit left behind by a previous run.
    await db.$executeRaw`TRUNCATE "User", "MeetingSession", "AgendaTemplate", "RateLimit", "Verification" RESTART IDENTITY CASCADE`;

    const id: Record<string, string> = {};
    for (const [nama, akun] of Object.entries(AKUN_UJI)) {
      id[nama] = randomUUID();
      await db.user.create({
        data: {
          id: id[nama],
          name: `Synthetic ${nama}`,
          email: akun.email,
          role: akun.role,
          mustChangePassword: false,
          accounts: {
            create: {
              id: randomUUID(),
              accountId: id[nama],
              providerId: "credential",
              password: await hashPassword(sandi!),
            },
          },
        },
      });
    }
    // Fixed ids, so the IDOR scenarios do not depend on autoincrement order.
    for (const [pemilik, meeting] of Object.entries(MEETING_UJI))
      await db.meetingSession.create({
        data: { ...meeting, ownerId: id[pemilik] },
      });
    await db.agendaTemplate.createMany({
      data: seedAgendaTemplates.map((t) => ({
        ...t,
        agendaItems: [...t.agendaItems],
      })),
    });
    console.log(
      `Seed uji selesai: ${Object.keys(AKUN_UJI).length} akun, ${Object.keys(MEETING_UJI).length} meeting, dan ${seedAgendaTemplates.length} template sintetis.`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Prisma errors can carry submitted values; print only our own messages.
  const code = (error as { code?: string }).code;
  console.error(
    code
      ? `Seed uji gagal: ${code}.`
      : `Seed uji gagal: ${error instanceof Error ? error.message.split("\n")[0] : "unknown error"}`,
  );
  process.exitCode = 1;
});
