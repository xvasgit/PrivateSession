import "server-only";
import registryJson from "./review-keys.json";
import {
  importSigningKey,
  reviewDigest,
  reviewKeyRegistrySchema,
  signatureFromBytes,
  signatureToBytes,
  signReview,
  verifyReview,
  type ReviewAttestation,
  type ReviewKeyRegistry,
  type ReviewSigner,
  type VerifyResult,
} from "./review-signature";
import type { MeetingReview } from "../meetings/review";

/** Public registry (committed). Tests may add ephemeral keys, nothing else may. */
export function reviewKeyRegistry(): ReviewKeyRegistry {
  const base = reviewKeyRegistrySchema.parse(registryJson);
  const extra = process.env.REVIEW_KEYS_TEST_REGISTRY;
  if (process.env.NODE_ENV === "test" && extra) {
    const test = reviewKeyRegistrySchema.parse(JSON.parse(extra));
    return { version: 1, keys: [...base.keys, ...test.keys] };
  }
  return base;
}

let signerPromise: Promise<ReviewSigner> | undefined;
function signer() {
  // Read on first use; key changes require a restart (as for the data keys).
  return (signerPromise ??= importSigningKey(
    process.env.REVIEW_SIGNING_KEY,
    process.env.REVIEW_SIGNING_KEY_ID,
  ));
}

export type StoredSignature = {
  reviewSignature: Uint8Array<ArrayBuffer>;
  reviewSignedAt: Date;
  reviewSigningKeyId: string;
};
export type SignatureRow = {
  id: number;
  ownerId: string;
  reviewSignature: Uint8Array<ArrayBuffer> | null;
  reviewSignedAt: Date | null;
  reviewSigningKeyId: string | null;
};
export type ReviewSignatureStatus = VerifyResult | { status: "unsigned" };

export async function signStoredReview(input: {
  meetingId: number;
  ownerId: string;
  review: MeetingReview;
}): Promise<StoredSignature> {
  const att = await signReview(input, await signer(), reviewKeyRegistry());
  return {
    reviewSignature: signatureToBytes(att.signature),
    reviewSignedAt: new Date(att.payload.signedAt),
    reviewSigningKeyId: att.payload.keyId,
  };
}

/** Rebuilds the signed statement from the row and the decrypted review. */
export async function attestationFor(
  row: SignatureRow,
  review: MeetingReview,
): Promise<ReviewAttestation | null> {
  if (!row.reviewSignature || !row.reviewSignedAt || !row.reviewSigningKeyId)
    return null;
  return {
    payload: {
      v: 1,
      purpose: "privatesession.meeting-review",
      meetingId: row.id,
      ownerId: row.ownerId,
      reviewSha256: await reviewDigest(review),
      signedAt: row.reviewSignedAt.toISOString(),
      keyId: row.reviewSigningKeyId,
    },
    signature: signatureFromBytes(row.reviewSignature),
  };
}

export async function verifyStoredReview(
  row: SignatureRow,
  review: MeetingReview,
): Promise<ReviewSignatureStatus> {
  const att = await attestationFor(row, review);
  if (!att) return { status: "unsigned" };
  return verifyReview(att, reviewKeyRegistry(), {
    meetingId: row.id,
    ownerId: row.ownerId,
    review,
  });
}
