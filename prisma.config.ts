import "./scripts/load-lab-env";
import { defineConfig } from "prisma/config";
import { prismaDatasource } from "./lib/database/lab-config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Decides per command whether a hosted database is allowed (module 13).
  datasource: prismaDatasource(process.argv.slice(2), process.env),
});
