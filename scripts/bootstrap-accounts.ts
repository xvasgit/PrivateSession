import "./load-lab-env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { bootstrapAccounts } from "../lib/auth/bootstrap";
import { localDatabaseUrl } from "../lib/database/lab-config";

async function main() {
  const db = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: localDatabaseUrl(process.env.DATABASE_URL),
    }),
    log: [],
  });
  try {
    await bootstrapAccounts(db, process.env);
    console.log(
      "Account bootstrap complete. Existing credentials/status preserved. New credentials require replacement at first sign-in.",
    );
  } finally {
    await db.$disconnect();
  }
}
main().catch(() => {
  console.error(
    "Bootstrap failed. Check local setup and identity conflicts. No secrets were logged.",
  );
  process.exitCode = 1;
});
