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
  if (!existsSync(envFile))
    throw new Error(
      "Create the ignored .env.test file first (copy .env.test.example).",
    );
  config({ path: envFile, override: true, quiet: true });
  return pastikanBasisDataUji(process.env.DATABASE_URL);
}

export function pastikanBasisDataUji(value: string | undefined): string {
  const url = localDatabaseUrl(value);
  if (!decodeURIComponent(new URL(url).pathname).endsWith("_test"))
    throw new Error("DATABASE_URL in .env.test must name a *_test database.");
  return url;
}
