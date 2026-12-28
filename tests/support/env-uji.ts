import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { localDatabaseUrl } from "../../lib/database/lab-config";

const envFile = fileURLToPath(new URL("../../.env.test", import.meta.url));

/**
 * Loads only .env.test (overriding the shell) and returns its database URL.
 * Integration tests, the E2E seed and Playwright all delete or truncate rows,
 * so every one of them goes through this guard: loopback host, *_test database.
 */
export function muatEnvUji(): string {
  if (existsSync(envFile))
    config({ path: envFile, override: true, quiet: true });
  else if (!process.env.CI)
    // CI has no .env.test: the workflow sets the same variables on the job.
    throw new Error(
      "Create the ignored .env.test file first (copy .env.test.example).",
    );
  return pastikanBasisDataUji(process.env.DATABASE_URL);
}

export function pastikanBasisDataUji(value: string | undefined): string {
  const url = localDatabaseUrl(value);
  if (!decodeURIComponent(new URL(url).pathname).endsWith("_test"))
    throw new Error("The test DATABASE_URL must name a *_test database.");
  return url;
}
