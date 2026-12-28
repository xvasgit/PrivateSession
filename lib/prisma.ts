import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { verifiedDatabaseUrl } from "./database/lab-config";

const globals = globalThis as typeof globalThis & {
  privateSessionDatabase?: PrismaClient;
};

/** Lazy initialization keeps unrelated public pages independent of lab secrets. */
export function getPrisma(): PrismaClient {
  return (globals.privateSessionDatabase ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString: verifiedDatabaseUrl(process.env.DATABASE_URL),
      connectionTimeoutMillis: 5000,
    }),
    log:
      process.env.NODE_ENV === "development"
        ? process.env.PRISMA_QUERY_LOG === "true"
          ? ["query", "warn", "error"]
          : ["warn", "error"]
        : [],
    errorFormat: "minimal",
  }));
}
