import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

// Load only .env.test and let it override anything inherited from the shell.
const envFile = fileURLToPath(new URL("../../.env.test", import.meta.url));
if (!existsSync(envFile))
  throw new Error(
    "Create the ignored .env.test file (see docs/praktikum/modul-09.md) before npm run test:db.",
  );
config({ path: envFile, override: true, quiet: true });

// These tests delete rows. Refuse to run against anything but a *_test database.
const name = decodeURIComponent(
  new URL(process.env.DATABASE_URL ?? "postgresql://invalid/").pathname,
).slice(1);
if (!name.endsWith("_test"))
  throw new Error("DATABASE_URL in .env.test must name a *_test database.");

// A throwaway CSPRNG key: test ciphertext must never use the lab key.
process.env.DATA_ENCRYPTION_KEY ||= randomBytes(32).toString("base64");
