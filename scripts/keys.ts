/**
 * Kripto Tugas 3: operator CLI for the key hierarchy and review-signing keys.
 * Never prints a secret: only key ids, fingerprints and counts.
 *
 *   npm run keys -- kek:new <env-file>           new KEK, appended to DATA_KEKS and made active
 *   npm run keys -- kek:retire <env-file> <id>   remove a KEK once no meeting uses it (revocation)
 *   npm run keys -- sign:new <env-file>          new Ed25519 signing key; that file's previous key -> retired
 *   npm run keys -- sign:revoke <key-id>         mark a signing key revoked in the registry
 *   npm run keys -- status                       meetings per KEK id and legacy count
 *   npm run keys -- migrate                      legacy static-key meetings -> own DEK
 *   npm run keys -- rotate-kek                   re-wrap every DEK under DATA_KEK_ACTIVE
 *   npm run keys -- rotate-dek <meeting-id>      new DEK for one meeting (compromise response)
 *
 * Database commands use .env.local (via load-lab-env); run them against the
 * test database with: node_modules/.bin/dotenv -e .env.test -o -- tsx scripts/keys.ts status
 * Restart the app after changing keys: it reads them once per process.
 */
import "./load-lab-env";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { localDatabaseUrl } from "../lib/database/lab-config";
import { generateKekMaterial, parseKekRing } from "../lib/crypto/envelope";
import { importTranscriptKey } from "../lib/crypto/transcript-encryption";
import {
  registryEntry,
  reviewKeyRegistrySchema,
  type ReviewKeyRegistry,
} from "../lib/crypto/review-signature";
import {
  keyStatus,
  migrateLegacyMeetings,
  rotateKek,
  rotateMeetingDek,
} from "../lib/meetings/key-rotation";
import { positiveId } from "../lib/meetings/schema";

const REGISTRY = fileURLToPath(
  new URL("../lib/crypto/review-keys.json", import.meta.url),
);

function envFile(path: string | undefined) {
  if (
    !path ||
    !/(^|[\\/])\.env(\.[\w-]+)?$/.test(path) ||
    path.endsWith(".example")
  )
    throw new Error(
      "Give an ignored env file such as .env.local or .env.test.",
    );
  return path;
}
/** Sets NAME=value in an env file, keeping every other line untouched. */
function setEnv(path: string, name: string, value: string) {
  const text = existsSync(path) ? readFileSync(path, "utf8") : "";
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.length ? text.split(/\r?\n/) : [];
  const at = lines.findIndex((l) => l.startsWith(`${name}=`));
  if (at >= 0) lines[at] = `${name}=${value}`;
  else {
    if (lines.length && lines[lines.length - 1] === "") lines.pop();
    lines.push(`${name}=${value}`, "");
  }
  writeFileSync(path, lines.join(eol));
}
function getEnv(path: string, name: string) {
  if (!existsSync(path)) return undefined;
  const line = readFileSync(path, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${name}=`));
  return line?.slice(name.length + 1) || undefined;
}
function readRegistry(): ReviewKeyRegistry {
  return reviewKeyRegistrySchema.parse(
    JSON.parse(readFileSync(REGISTRY, "utf8")),
  );
}
function writeRegistry(registry: ReviewKeyRegistry) {
  writeFileSync(
    REGISTRY,
    `${JSON.stringify(reviewKeyRegistrySchema.parse(registry), null, 2)}\n`,
  );
}
function database() {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: localDatabaseUrl(process.env.DATABASE_URL),
      connectionTimeoutMillis: 5000,
    }),
    log: [],
    errorFormat: "minimal",
  });
}
const ring = () =>
  parseKekRing(process.env.DATA_KEKS, process.env.DATA_KEK_ACTIVE);

async function main() {
  const [command, a, b] = process.argv.slice(2);
  switch (command) {
    case "kek:new": {
      const path = envFile(a);
      const kek = generateKekMaterial();
      const current = getEnv(path, "DATA_KEKS");
      setEnv(
        path,
        "DATA_KEKS",
        current
          ? `${current},${kek.id}:${kek.value}`
          : `${kek.id}:${kek.value}`,
      );
      setEnv(path, "DATA_KEK_ACTIVE", kek.id);
      console.log(`New KEK ${kek.id} added to ${path} and made active.`);
      console.log("Restart the app, then run: npm run keys -- rotate-kek");
      return;
    }
    case "kek:retire": {
      const path = envFile(a);
      if (!b) throw new Error("Give the KEK id to retire.");
      if (getEnv(path, "DATA_KEK_ACTIVE") === b)
        throw new Error(
          "The active KEK cannot be retired; create and rotate to a new one first.",
        );
      const db = database();
      try {
        const used = (await keyStatus(db)).byKek[b] ?? 0;
        if (used)
          throw new Error(
            `${used} meeting(s) still use ${b}; run rotate-kek first.`,
          );
      } finally {
        await db.$disconnect();
      }
      const list = (getEnv(path, "DATA_KEKS") ?? "")
        .split(",")
        .filter((e) => e && !e.startsWith(`${b}:`));
      setEnv(path, "DATA_KEKS", list.join(","));
      console.log(
        `KEK ${b} removed from ${path}; data wrapped only by it can no longer be opened.`,
      );
      return;
    }
    case "sign:new": {
      const path = envFile(a);
      const pair = (await crypto.subtle.generateKey("Ed25519", true, [
        "sign",
        "verify",
      ])) as CryptoKeyPair;
      const pkcs8 = Buffer.from(
        await crypto.subtle.exportKey("pkcs8", pair.privateKey),
      );
      const raw = new Uint8Array(
        await crypto.subtle.exportKey("raw", pair.publicKey),
      );
      const keyId = `rsk-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${Buffer.from(crypto.getRandomValues(new Uint8Array(3))).toString("hex")}`;
      const registry = readRegistry();
      const now = new Date();
      // One active key per environment: only this env file's own key is replaced,
      // so creating the production key does not retire the lab key.
      const previous = getEnv(path, "REVIEW_SIGNING_KEY_ID");
      for (const key of registry.keys)
        if (key.status === "active" && key.keyId === previous)
          Object.assign(key, {
            status: "retired",
            retiredAt: now.toISOString(),
          });
      registry.keys.push(await registryEntry(keyId, raw, now));
      writeRegistry(registry);
      setEnv(path, "REVIEW_SIGNING_KEY", pkcs8.toString("base64"));
      setEnv(path, "REVIEW_SIGNING_KEY_ID", keyId);
      pkcs8.fill(0);
      const entry = registry.keys.at(-1)!;
      console.log(`New review-signing key ${keyId} written to ${path}.`);
      console.log(
        `Public key added to lib/crypto/review-keys.json (commit it). Fingerprint: ${entry.fingerprint}`,
      );
      return;
    }
    case "sign:revoke": {
      const registry = readRegistry();
      const key = registry.keys.find((k) => k.keyId === a);
      if (!key) throw new Error("Unknown signing key id.");
      Object.assign(key, {
        status: "revoked",
        revokedAt: new Date().toISOString(),
      });
      writeRegistry(registry);
      console.log(
        `Signing key ${a} revoked: its signatures now report "revoked-key". Create a new key with sign:new.`,
      );
      return;
    }
    case "status":
    case "migrate":
    case "rotate-kek":
    case "rotate-dek": {
      const db = database();
      try {
        if (command === "migrate") {
          const done = await migrateLegacyMeetings(db, {
            ring: await ring(),
            legacyKey: await importTranscriptKey(
              process.env.DATA_ENCRYPTION_KEY,
            ),
          });
          console.log(
            `Migrated ${done.meetings} legacy meeting(s), ${done.segments} segment(s) re-encrypted.`,
          );
        } else if (command === "rotate-kek") {
          const done = await rotateKek(db, await ring());
          console.log(
            `Re-wrapped ${done.rewrapped} DEK(s) under ${process.env.DATA_KEK_ACTIVE}; no transcript re-encrypted.`,
          );
        } else if (command === "rotate-dek") {
          const id = positiveId.parse(a);
          const done = await rotateMeetingDek(db, await ring(), id);
          console.log(
            `Meeting ${id}: new DEK, ${done.segments} segment(s) re-encrypted.`,
          );
        }
        const status = await keyStatus(db);
        console.log(
          `Active KEK: ${process.env.DATA_KEK_ACTIVE ?? "(not configured)"} | legacy meetings: ${status.legacy} | by KEK: ${JSON.stringify(status.byKek)}`,
        );
      } finally {
        await db.$disconnect();
      }
      return;
    }
    default:
      console.log(
        readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0],
      );
      process.exitCode = command ? 1 : 0;
  }
}

main().catch((error: unknown) => {
  // Only our own messages: never database errors (they can echo values).
  const message =
    error instanceof Error && !/prisma|postgres/i.test(error.message)
      ? error.message
      : "Key command failed.";
  console.error(message);
  process.exitCode = 1;
});
