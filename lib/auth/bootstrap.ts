import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { PrismaClient } from "../../generated/prisma/client";
import { insertCredential, LEGACY_USER_ID } from "./accounts";
import { emailSchema, passwordSchema } from "./schemas";

/**
 * Creates the first ADMIN and activates the legacy member, once. Safe to repeat:
 * existing credentials, roles and status are never changed.
 */
export async function bootstrapAccounts(
  db: PrismaClient,
  env: Record<string, string | undefined>,
) {
  const email = emailSchema.parse(env.BOOTSTRAP_ADMIN_EMAIL);
  const adminPassword = passwordSchema.parse(env.BOOTSTRAP_ADMIN_PASSWORD);
  const legacyPassword = passwordSchema.parse(env.LEGACY_MEMBER_PASSWORD);
  const [adminHash, legacyHash] = await Promise.all([
    hashPassword(adminPassword),
    hashPassword(legacyPassword),
  ]);
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(106061)`;
    const admins = await tx.user.findMany({ where: { role: "ADMIN" } });
    if (admins.length) {
      if (!admins.some((user) => user.email === email))
        throw new Error("Bootstrap identity conflict");
    } else {
      const user = await tx.user.create({
        data: {
          id: randomUUID(),
          name: "Lab administrator",
          email,
          role: "ADMIN",
          status: "ACTIVE",
          mustChangePassword: true,
        },
      });
      await insertCredential(tx, user.id, adminHash);
    }
    const legacy = await tx.user.findUniqueOrThrow({
      where: { id: LEGACY_USER_ID },
      include: { accounts: true },
    });
    if (!legacy.accounts.length) {
      await insertCredential(tx, legacy.id, legacyHash);
      await tx.user.update({
        where: { id: legacy.id },
        data: { status: "ACTIVE", mustChangePassword: true },
      });
    }
  });
}
