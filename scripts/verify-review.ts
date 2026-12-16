/**
 * Kripto Tugas 3 Part A: verifies an exported signed review OFFLINE.
 * Needs no account, database or secret: only the public key registry.
 *
 *   npm run review:verify -- <meeting-N-signed-review.json> [registry.json]
 *
 * Exit code 0 = verified, 1 = anything else (fail closed).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  reviewKeyRegistrySchema,
  verifyReview,
} from "../lib/crypto/review-signature";

const exportSchema = z.object({
  format: z.literal("privatesession.signed-review.v1"),
  review: z.strictObject({
    summary: z.string(),
    insights: z.string(),
    followUps: z.string(),
  }),
  attestation: z.unknown(),
});

async function main() {
  const [file, registryPath] = process.argv.slice(2);
  if (!file)
    throw new Error("Usage: npm run review:verify -- <file> [registry.json]");
  const registry = reviewKeyRegistrySchema.parse(
    JSON.parse(
      readFileSync(
        registryPath ??
          fileURLToPath(
            new URL("../lib/crypto/review-keys.json", import.meta.url),
          ),
        "utf8",
      ),
    ),
  );
  const parsed = exportSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    console.log(
      "NOT VERIFIED: the file is not a PrivateSession signed review.",
    );
    process.exitCode = 1;
    return;
  }
  const att = parsed.data.attestation as {
    payload?: { meetingId?: number; ownerId?: string };
  };
  // The review text is re-hashed here; meeting and owner come from the signed payload.
  const result = await verifyReview(parsed.data.attestation, registry, {
    meetingId: att.payload?.meetingId ?? -1,
    ownerId: att.payload?.ownerId ?? "",
    review: parsed.data.review,
  });
  if (result.status === "verified") {
    console.log(
      `VERIFIED: meeting ${att.payload?.meetingId}, signed ${result.signedAt} with ${result.keyId} (${result.keyStatus}).`,
    );
    console.log(`Key fingerprint: ${result.fingerprint}`);
  } else {
    console.log(`NOT VERIFIED (${result.status}).`);
    process.exitCode = 1;
  }
}

main().catch(() => {
  console.log("NOT VERIFIED: the file or registry could not be read.");
  process.exitCode = 1;
});
