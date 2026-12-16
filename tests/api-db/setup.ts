import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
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

// Kripto Tugas 3: throwaway KEK ring and Ed25519 signing key for this run only.
process.env.DATA_KEKS ||= `kek-test-a:${randomBytes(32).toString("base64")}`;
process.env.DATA_KEK_ACTIVE ||= "kek-test-a";
if (!process.env.REVIEW_SIGNING_KEY) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const raw = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
  process.env.REVIEW_SIGNING_KEY = privateKey
    .export({ format: "der", type: "pkcs8" })
    .toString("base64");
  process.env.REVIEW_SIGNING_KEY_ID = "rsk-test-a";
  // Accepted by review-signing.server only when NODE_ENV === "test".
  process.env.REVIEW_KEYS_TEST_REGISTRY = JSON.stringify({
    version: 1,
    keys: [
      {
        keyId: "rsk-test-a",
        algorithm: "Ed25519",
        publicKey: raw.toString("base64url"),
        fingerprint: `SHA256:${createHash("sha256").update(raw).digest("hex")}`,
        status: "active",
        createdAt: new Date().toISOString(),
      },
    ],
  });
}
