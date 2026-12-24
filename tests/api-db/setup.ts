import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { muatEnvUji } from "../support/env-uji";

// These tests delete rows. Refuse to run against anything but a *_test database.
muatEnvUji();

// Real sign-in tests (sesi.test.ts) need an auth secret and origin; never the lab's.
process.env.BETTER_AUTH_SECRET ||= randomBytes(32).toString("base64");
process.env.BETTER_AUTH_URL ||= "http://localhost:3000";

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
