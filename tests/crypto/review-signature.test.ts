import { describe, expect, it } from "vitest";
import {
  importSigningKey,
  registryEntry,
  reviewDigest,
  signReview,
  verifyReview,
  type ReviewKeyRegistry,
  type ReviewSigner,
} from "../../lib/crypto/review-signature";

// Kripto Tugas 3 Part A scenarios (S-A1..S-A10). Synthetic data only.
const review = {
  summary: "Synthetic decision: ship v0.3",
  insights: "Owner-scoped keys",
  followUps: "Rotate KEK",
};
const expected = { meetingId: 42, ownerId: "synthetic-owner", review };

async function newSigner(keyId: string): Promise<ReviewSigner> {
  const pair = (await crypto.subtle.generateKey("Ed25519", true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  return importSigningKey(Buffer.from(pkcs8).toString("base64"), keyId);
}
async function registryWith(
  ...signers: ReviewSigner[]
): Promise<ReviewKeyRegistry> {
  return {
    version: 1,
    keys: await Promise.all(
      signers.map((s) => registryEntry(s.keyId, s.publicKeyRaw)),
    ),
  };
}

describe("Ed25519 signed meeting reviews", () => {
  it("S-A1 signs a saved review and verifies it with the registered public key", async () => {
    const signer = await newSigner("rsk-2026-a");
    const registry = await registryWith(signer);
    const att = await signReview(expected, signer, registry);
    expect(att.payload.reviewSha256).toBe(await reviewDigest(review));
    const result = await verifyReview(att, registry, expected);
    expect(result.status).toBe("verified");
    expect(result.fingerprint).toBe(registry.keys[0].fingerprint);
  });

  it("S-A2 (negative) rejects a review whose text changed after signing", async () => {
    const signer = await newSigner("rsk-2026-a");
    const registry = await registryWith(signer);
    const att = await signReview(expected, signer, registry);
    const tampered = { ...review, summary: "Synthetic decision: do not ship" };
    expect(
      (await verifyReview(att, registry, { ...expected, review: tampered }))
        .status,
    ).toBe("invalid");
  });

  it("S-A3 (negative) rejects a signature moved to another meeting or owner", async () => {
    const signer = await newSigner("rsk-2026-a");
    const registry = await registryWith(signer);
    const att = await signReview(expected, signer, registry);
    expect(
      (await verifyReview(att, registry, { ...expected, meetingId: 43 }))
        .status,
    ).toBe("invalid");
    expect(
      (await verifyReview(att, registry, { ...expected, ownerId: "intruder" }))
        .status,
    ).toBe("invalid");
    // Editing the signed payload itself breaks the Ed25519 signature.
    const edited = { ...att, payload: { ...att.payload, meetingId: 43 } };
    expect(
      (await verifyReview(edited, registry, { ...expected, meetingId: 43 }))
        .status,
    ).toBe("invalid");
  });

  it("S-A4 (negative) rejects a signature from another key presented under a registered key id", async () => {
    const real = await newSigner("rsk-2026-a");
    const forger = await newSigner("rsk-2026-a"); // same id, different key pair
    const registry = await registryWith(real);
    const forged = await signReview(
      expected,
      forger,
      await registryWith(forger),
    );
    expect((await verifyReview(forged, registry, expected)).status).toBe(
      "invalid",
    );
  });

  it("S-A5 (negative) reports unknown and revoked keys instead of trusting them", async () => {
    const signer = await newSigner("rsk-2026-a");
    const registry = await registryWith(signer);
    const att = await signReview(expected, signer, registry);
    expect(
      (await verifyReview(att, { version: 1, keys: [] }, expected)).status,
    ).toBe("unknown-key");
    const revoked: ReviewKeyRegistry = {
      version: 1,
      keys: [
        {
          ...registry.keys[0],
          status: "revoked",
          revokedAt: new Date().toISOString(),
        },
      ],
    };
    expect((await verifyReview(att, revoked, expected)).status).toBe(
      "revoked-key",
    );
  });

  it("S-A6 keeps old signatures valid after rotation (retired key) but rejects signatures dated after retirement", async () => {
    const old = await newSigner("rsk-2026-a");
    const registry = await registryWith(old);
    const before = await signReview(
      { ...expected, signedAt: new Date("2026-12-01T00:00:00Z") },
      old,
      registry,
    );
    const after = await signReview(
      { ...expected, signedAt: new Date("2026-12-20T00:00:00Z") },
      old,
      registry,
    );
    const rotated: ReviewKeyRegistry = {
      version: 1,
      keys: [
        {
          ...registry.keys[0],
          status: "retired",
          retiredAt: "2026-12-16T00:00:00.000Z",
        },
      ],
    };
    expect((await verifyReview(before, rotated, expected)).status).toBe(
      "verified",
    );
    expect((await verifyReview(after, rotated, expected)).status).toBe(
      "invalid",
    );
  });

  it("S-A7 (fail closed) refuses to sign with a key that is not active in the registry", async () => {
    const signer = await newSigner("rsk-2026-a");
    const other = await newSigner("rsk-2026-b");
    await expect(
      signReview(expected, signer, await registryWith(other)),
    ).rejects.toThrow(
      "Review signing key is not active in the public registry.",
    );
    const retired = await registryWith(signer);
    retired.keys[0].status = "retired";
    await expect(signReview(expected, signer, retired)).rejects.toThrow();
  });

  it.each([
    ["missing", undefined],
    ["truncated signature", { payload: {}, signature: "AAAA" }],
    ["extra field", { payload: {}, signature: "A".repeat(86), x: 1 }],
  ])(
    "S-A8 (negative) treats a malformed attestation (%s) as invalid",
    async (_name, value) => {
      const signer = await newSigner("rsk-2026-a");
      expect(
        (await verifyReview(value, await registryWith(signer), expected))
          .status,
      ).toBe("invalid");
    },
  );

  it("S-A9 rejects a flipped signature bit", async () => {
    const signer = await newSigner("rsk-2026-a");
    const registry = await registryWith(signer);
    const att = await signReview(expected, signer, registry);
    const bytes = Buffer.from(att.signature, "base64url");
    bytes[10] ^= 0x01;
    expect(
      (
        await verifyReview(
          { ...att, signature: bytes.toString("base64url") },
          registry,
          expected,
        )
      ).status,
    ).toBe("invalid");
  });

  it("S-A10 rejects a misconfigured signing key", async () => {
    await expect(importSigningKey(undefined, "rsk-2026-a")).rejects.toThrow(
      "Review signing is not configured.",
    );
    await expect(
      importSigningKey(
        Buffer.from("not a key").toString("base64"),
        "rsk-2026-a",
      ),
    ).rejects.toThrow("Review signing is not configured.");
  });
});
