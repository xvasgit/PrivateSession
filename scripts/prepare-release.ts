// Module 13: runs after `prisma migrate deploy` in a hosted build or the Compose
// `migrate` service. It only adds what is missing, so it may run on every release:
// - the public agenda templates, when the catalogue is empty;
// - the first accounts, while the BOOTSTRAP_* variables are set (remove them afterwards).
// Running it on the platform keeps the production connection string off laptops.
import "./load-lab-env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { bootstrapAccounts } from "../lib/auth/bootstrap";
import { verifiedDatabaseUrl } from "../lib/database/lab-config";
import { seedAgendaTemplates } from "../prisma/data-awal";

async function main() {
  const db = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: verifiedDatabaseUrl(process.env.DATABASE_URL),
      connectionTimeoutMillis: 15000, // a sleeping hosted database must wake up
    }),
    log: [],
    errorFormat: "minimal",
  });
  try {
    if ((await db.agendaTemplate.count()) === 0) {
      const { count } = await db.agendaTemplate.createMany({
        data: seedAgendaTemplates.map((t) => ({
          ...t,
          agendaItems: [...t.agendaItems],
        })),
        skipDuplicates: true,
      });
      console.log(`Release: ${count} agenda templates added.`);
    } else console.log("Release: catalogue already has templates.");

    if (process.env.BOOTSTRAP_ADMIN_EMAIL) {
      await bootstrapAccounts(db, process.env);
      console.log("Release: first accounts ready; remove BOOTSTRAP_* now.");
    } else console.log("Release: account bootstrap not requested.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Zod and Prisma messages can echo input, so print the error name only.
  console.error("Release preparation failed:", (error as Error).name);
  process.exitCode = 1;
});
