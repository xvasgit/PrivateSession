/**
 * Kripto Tugas 3 Part A: Ed25519 signatures on saved meeting reviews.
 *
 * When an owner saves a review, the server signs a canonical statement
 * {meeting, owner, SHA-256 of the review, time, key id}. Anyone holding the
 * public key from the committed registry (lib/crypto/review-keys.json, also
 * served at /api/v1/review-keys/) can verify an exported review offline, and
 * the app re-verifies on every read. Ed25519 (RFC 8032, FIPS 186-5) via Web
 * Crypto; deterministic signatures, no nonce to mismanage.
 *
 * Pure module: keys and registry are passed in explicitly.
 */
import { z } from "zod";
import type { MeetingReview } from "../meetings/review";

const DOMAIN = "privatesession/review-signature/v1\n";
const PURPOSE = "privatesession.meeting-review";
const KEY_ID = /^[a-z][a-z0-9-]{2,39}$/;

export const reviewKeyEntrySchema = z.strictObject({
  keyId: z.string().regex(KEY_ID),
  algorithm: z.literal("Ed25519"),
  publicKey: z.string().regex(/^[A-Za-z0-9_-]{43}$/), // base64url, 32 bytes
  fingerprint: z.string().regex(/^SHA256:[0-9a-f]{64}$/),
  status: z.enum(["active", "retired", "revoked"]),
  createdAt: z.iso.datetime(),
  retiredAt: z.iso.datetime().optional(),
  revokedAt: z.iso.datetime().optional(),
  note: z.string().max(200).optional(),
});
export const reviewKeyRegistrySchema = z.strictObject({
  version: z.literal(1),
  keys: z.array(reviewKeyEntrySchema),
});
export type ReviewKeyEntry = z.infer<typeof reviewKeyEntrySchema>;
export type ReviewKeyRegistry = z.infer<typeof reviewKeyRegistrySchema>;

export const reviewPayloadSchema = z.strictObject({
  v: z.literal(1),
  purpose: z.literal(PURPOSE),
  meetingId: z.number().int().positive().max(2147483647),
  ownerId: z.string().min(1).max(200),
  reviewSha256: z.string().regex(/^[0-9a-f]{64}$/),
  signedAt: z.iso.datetime(),
  keyId: z.string().regex(KEY_ID),
});
export type ReviewPayload = z.infer<typeof reviewPayloadSchema>;

export const attestationSchema = z.strictObject({
  payload: reviewPayloadSchema,
  signature: z.string().regex(/^[A-Za-z0-9_-]{86}$/), // base64url, 64 bytes
});
export type ReviewAttestation = z.infer<typeof attestationSchema>;

export type VerifyStatus =
  "verified" | "invalid" | "unknown-key" | "revoked-key";
export type VerifyResult = {
  status: VerifyStatus;
  keyId?: string;
  signedAt?: string;
  fingerprint?: string;
  keyStatus?: ReviewKeyEntry["status"];
};

export type ReviewSigner = {
  keyId: string;
  privateKey: CryptoKey;
  publicKeyRaw: Uint8Array<ArrayBuffer>;
};

const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const fromB64url = (s: string) => Uint8Array.from(Buffer.from(s, "base64url"));

export async function fingerprintOf(publicKeyRaw: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest("SHA-256", publicKeyRaw);
  return `SHA256:${Buffer.from(digest).toString("hex")}`;
}

/** SHA-256 over a fixed-order JSON encoding of the plaintext review. */
export async function reviewDigest(review: MeetingReview) {
  const canonical = JSON.stringify({
    summary: review.summary,
    insights: review.insights,
    followUps: review.followUps,
  });
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical),
  );
  return Buffer.from(digest).toString("hex");
}

/** Domain-separated, fixed-order bytes that are actually signed. */
export function signingInput(payload: ReviewPayload) {
  const p = reviewPayloadSchema.parse(payload);
  const canonical = JSON.stringify({
    v: p.v,
    purpose: p.purpose,
    meetingId: p.meetingId,
    ownerId: p.ownerId,
    reviewSha256: p.reviewSha256,
    signedAt: p.signedAt,
    keyId: p.keyId,
  });
  return new TextEncoder().encode(DOMAIN + canonical);
}

/** Imports a PKCS#8 Ed25519 private key (Base64) and derives its public key. */
export async function importSigningKey(
  pkcs8Base64: string | undefined,
  keyId: string | undefined,
): Promise<ReviewSigner> {
  if (!pkcs8Base64 || !keyId || !KEY_ID.test(keyId))
    throw new Error("Review signing is not configured.");
  const der = Uint8Array.from(Buffer.from(pkcs8Base64, "base64"));
  try {
    // Extractable only long enough to read the public half (JWK "x").
    const temp = await crypto.subtle.importKey("pkcs8", der, "Ed25519", true, [
      "sign",
    ]);
    const jwk = await crypto.subtle.exportKey("jwk", temp);
    if (!jwk.x) throw new Error("missing public key");
    const privateKey = await crypto.subtle.importKey(
      "pkcs8",
      der,
      "Ed25519",
      false,
      ["sign"],
    );
    return { keyId, privateKey, publicKeyRaw: fromB64url(jwk.x) };
  } catch {
    throw new Error("Review signing is not configured.");
  } finally {
    der.fill(0);
  }
}

function entryFor(registry: ReviewKeyRegistry, keyId: string) {
  return reviewKeyRegistrySchema
    .parse(registry)
    .keys.find((k) => k.keyId === keyId);
}

/**
 * Signs only with a key the public registry lists as active and whose public
 * half matches, so the server can never emit signatures nobody can verify.
 */
export async function signReview(
  input: {
    meetingId: number;
    ownerId: string;
    review: MeetingReview;
    signedAt?: Date;
  },
  signer: ReviewSigner,
  registry: ReviewKeyRegistry,
): Promise<ReviewAttestation> {
  const entry = entryFor(registry, signer.keyId);
  if (
    !entry ||
    entry.status !== "active" ||
    entry.publicKey !== b64url(signer.publicKeyRaw)
  )
    throw new Error("Review signing key is not active in the public registry.");
  const payload: ReviewPayload = {
    v: 1,
    purpose: PURPOSE,
    meetingId: input.meetingId,
    ownerId: input.ownerId,
    reviewSha256: await reviewDigest(input.review),
    signedAt: (input.signedAt ?? new Date()).toISOString(),
    keyId: signer.keyId,
  };
  const signature = await crypto.subtle.sign(
    "Ed25519",
    signer.privateKey,
    signingInput(payload),
  );
  return { payload, signature: b64url(new Uint8Array(signature)) };
}

/**
 * Verifies an attestation against the registry and, when given, the expected
 * meeting, owner and plaintext review. Never throws for bad input: anything
 * that does not fully verify is reported as not verified (fail closed).
 */
export async function verifyReview(
  attestation: unknown,
  registry: ReviewKeyRegistry,
  expected?: { meetingId: number; ownerId: string; review: MeetingReview },
): Promise<VerifyResult> {
  const parsed = attestationSchema.safeParse(attestation);
  if (!parsed.success) return { status: "invalid" };
  const { payload, signature } = parsed.data;
  const base = { keyId: payload.keyId, signedAt: payload.signedAt };
  const entry = entryFor(registry, payload.keyId);
  if (!entry) return { ...base, status: "unknown-key" };
  const meta = {
    ...base,
    fingerprint: entry.fingerprint,
    keyStatus: entry.status,
  };
  // A revoked key may be in an attacker's hands, who can also back-date signedAt.
  if (entry.status === "revoked") return { ...meta, status: "revoked-key" };
  // A retired key keeps verifying old signatures but cannot vouch for new ones.
  if (
    entry.retiredAt &&
    Date.parse(payload.signedAt) > Date.parse(entry.retiredAt)
  )
    return { ...meta, status: "invalid" };
  if (
    expected &&
    (expected.meetingId !== payload.meetingId ||
      expected.ownerId !== payload.ownerId ||
      (await reviewDigest(expected.review)) !== payload.reviewSha256)
  )
    return { ...meta, status: "invalid" };
  try {
    const publicKey = await crypto.subtle.importKey(
      "raw",
      fromB64url(entry.publicKey),
      "Ed25519",
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      "Ed25519",
      publicKey,
      fromB64url(signature),
      signingInput(payload),
    );
    return { ...meta, status: ok ? "verified" : "invalid" };
  } catch {
    return { ...meta, status: "invalid" };
  }
}

/** Builds a registry entry for a freshly generated public key (key CLI, tests). */
export async function registryEntry(
  keyId: string,
  publicKeyRaw: Uint8Array<ArrayBuffer>,
  createdAt = new Date(),
): Promise<ReviewKeyEntry> {
  return reviewKeyEntrySchema.parse({
    keyId,
    algorithm: "Ed25519",
    publicKey: b64url(publicKeyRaw),
    fingerprint: await fingerprintOf(publicKeyRaw),
    status: "active",
    createdAt: createdAt.toISOString(),
  });
}

/** Signature bytes <-> stored column. */
export const signatureToBytes = (s: string) => fromB64url(s);
export const signatureFromBytes = (b: Uint8Array) => b64url(b);
