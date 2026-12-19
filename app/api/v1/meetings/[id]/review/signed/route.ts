import { requireApiPermission } from "../../../../../../../lib/api/auth.server";
import {
  invalidIdProblem,
  meetingNotFoundProblem,
  problem,
  readId,
} from "../../../../../../../lib/api/problem";
import {
  attestationFor,
  verifyStoredReview,
} from "../../../../../../../lib/crypto/review-signing.server";
import { meetingCipher } from "../../../../../../../lib/crypto/transcript-encryption.server";
import { cakupanMeeting } from "../../../../../../../lib/otorisasi";
import { getPrisma } from "../../../../../../../lib/prisma";

type RouteCtx = { params: Promise<{ id: string }> };

/**
 * Kripto Tugas 3 Part A: exports the owner's decrypted review together with its
 * Ed25519 attestation, so it can be verified offline against the public key
 * registry (scripts/verify-review.ts or any Ed25519 implementation). Only a
 * review whose signature verifies right now is exported (fail closed).
 */
export async function GET(_request: Request, { params }: RouteCtx) {
  const auth = await requireApiPermission("meeting:baca", "/api/v1/meetings/");
  if (!auth.ok) return auth.response;

  const id = await readId(params);
  if (id === null) return invalidIdProblem();
  const instance = `/api/v1/meetings/${id}/review/signed/`;

  try {
    const row = await getPrisma().meetingSession.findUnique({
      where: { id, ...cakupanMeeting(auth.pengguna) },
    });
    if (!row)
      return meetingNotFoundProblem(id, instance, {
        userId: auth.pengguna.id,
        rute: "GET /api/v1/meetings/[id]/review/signed/",
      });
    const unavailable = (detail: string) =>
      problem(409, "Conflict", { detail, instance });
    if (!row.reviewCiphertext || !row.reviewIv)
      return unavailable("This meeting has no saved review to export.");

    let review;
    try {
      review = await (
        await meetingCipher(row)
      ).openReview({
        reviewCiphertext: row.reviewCiphertext,
        reviewIv: row.reviewIv,
      });
    } catch {
      return unavailable("The stored review could not be decrypted.");
    }
    const check = await verifyStoredReview(row, review);
    if (check.status !== "verified")
      return unavailable(
        check.status === "unsigned"
          ? "This review is not signed yet. Save it again to sign it."
          : "The stored review signature does not verify; nothing was exported.",
      );
    const attestation = await attestationFor(row, review);
    return Response.json(
      {
        format: "privatesession.signed-review.v1",
        review,
        attestation,
        verification: {
          algorithm: "Ed25519",
          keyId: check.keyId,
          fingerprint: check.fingerprint,
          registry: "/api/v1/review-keys/",
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "Content-Disposition": `attachment; filename="meeting-${id}-signed-review.json"`,
        },
      },
    );
  } catch {
    console.error("GET /api/v1/meetings/[id]/review/signed failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance,
    });
  }
}
