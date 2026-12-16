import type { ReviewSignatureStatus } from "@/lib/crypto/review-signing.server";

/** Kripto Tugas 3 Part A: shows the Ed25519 verification result of a saved review. */
export function ReviewSignatureBadge({
  meetingId,
  result,
}: {
  meetingId: number;
  result: ReviewSignatureStatus;
}) {
  if (result.status === "verified")
    return (
      <section
        aria-labelledby="review-signature"
        className="mt-8 rounded-xl border border-teal-200 bg-teal-50 p-5"
      >
        <h2 id="review-signature" className="text-lg font-bold">
          Review signature verified
        </h2>
        <p className="mt-2">
          Signed with Ed25519 key <code>{result.keyId}</code> on{" "}
          <time dateTime={result.signedAt}>{result.signedAt}</time>
          {result.keyStatus === "retired" && " (key since retired)"}.
        </p>
        <p className="mt-1 break-all text-sm">
          Key fingerprint: <code>{result.fingerprint}</code>
        </p>
        <a
          href={`/api/v1/meetings/${meetingId}/review/signed/`}
          className="mt-3 inline-block font-semibold text-teal-800 underline"
        >
          Download signed review (JSON)
        </a>
      </section>
    );
  if (result.status === "unsigned")
    return (
      <p className="mt-8">
        This review was saved before review signing was enabled. Save it again
        to sign it.
      </p>
    );
  const reason = {
    invalid: "the review does not match its signature",
    "unknown-key": "the signing key is not in the public key registry",
    "revoked-key": "the signing key has been revoked",
  }[result.status];
  return (
    <p role="alert" className="mt-8 font-semibold text-red-800">
      Review signature check failed: {reason}. Do not rely on this review.
    </p>
  );
}
