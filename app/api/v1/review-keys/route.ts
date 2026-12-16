import { reviewKeyRegistry } from "../../../../lib/crypto/review-signing.server";

/**
 * Kripto Tugas 3 Part A: the public Ed25519 review-signing key registry
 * (public keys, SHA-256 fingerprints, active/retired/revoked status). Public on
 * purpose: anyone can verify an exported review without an account.
 */
export async function GET() {
  return Response.json(reviewKeyRegistry(), {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
