import {
  isAccessDenied,
  requireApiPermission,
} from "../../../../../lib/api/auth.server";
import {
  invalidIdProblem,
  isPrismaCode,
  meetingNotFoundProblem,
  NO_STORE_HEADERS,
  problem,
  readId,
  readJson,
  validationProblem,
} from "../../../../../lib/api/problem";
import { verifyActor } from "../../../../../lib/auth/authorization";
import { meetingCipher } from "../../../../../lib/crypto/transcript-encryption.server";
import {
  verifyStoredReview,
  type ReviewSignatureStatus,
} from "../../../../../lib/crypto/review-signing.server";
import { emptyReview } from "../../../../../lib/meetings/review";
import { meetingPatchApiSchema } from "../../../../../lib/meetings/schema";
import { cakupanMeeting } from "../../../../../lib/otorisasi";
import { getPrisma } from "../../../../../lib/prisma";

type RouteCtx = { params: Promise<{ id: string }> };

/** Returns a single owner-scoped meeting session with decrypted review status. */
export async function GET(_request: Request, { params }: RouteCtx) {
  const auth = await requireApiPermission("meeting:baca", "/api/v1/meetings/");
  if (!auth.ok) return auth.response;

  const id = await readId(params);
  if (id === null) return invalidIdProblem();
  const instance = `/api/v1/meetings/${id}/`;

  try {
    const row = await getPrisma().meetingSession.findUnique({
      where: { id, ...cakupanMeeting(auth.pengguna) },
      select: {
        id: true,
        sessionCode: true,
        title: true,
        createdAt: true,
        ownerId: true,
        reviewCiphertext: true,
        reviewIv: true,
        dekWrapped: true,
        dekIv: true,
        dekKekId: true,
        reviewSignature: true,
        reviewSignedAt: true,
        reviewSigningKeyId: true,
        _count: { select: { segments: true } },
      },
    });
    if (!row)
      return meetingNotFoundProblem(id, instance, {
        userId: auth.pengguna.id,
        rute: "GET /api/v1/meetings/[id]/",
      });

    let reviewStatus: "empty" | "ok" | "unreadable" = "empty";
    let review: typeof emptyReview | null = emptyReview;
    if (row.reviewCiphertext !== null || row.reviewIv !== null) {
      if (!row.reviewCiphertext || !row.reviewIv) {
        reviewStatus = "unreadable";
        review = null;
      } else {
        try {
          // The meeting's own DEK (KEK -> DEK) or, for unmigrated rows, the legacy key.
          review = await (
            await meetingCipher(row)
          ).openReview({
            reviewCiphertext: row.reviewCiphertext,
            reviewIv: row.reviewIv,
          });
          reviewStatus = "ok";
        } catch {
          reviewStatus = "unreadable";
          review = null;
        }
      }
    }
    // Kripto Part A: re-verify the Ed25519 signature on every read.
    let reviewSignature: ReviewSignatureStatus | null = null;
    if (reviewStatus === "ok" && review)
      reviewSignature = await verifyStoredReview(row, review);

    return Response.json(
      {
        id: row.id,
        sessionCode: row.sessionCode,
        title: row.title,
        createdAt: row.createdAt.toISOString(),
        segmentCount: row._count.segments,
        reviewStatus,
        review,
        reviewSignature,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    console.error("GET /api/v1/meetings/[id] failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance,
    });
  }
}

/** Partially updates sessionCode and/or title for an owner-scoped meeting. */
export async function PATCH(request: Request, { params }: RouteCtx) {
  const auth = await requireApiPermission("meeting:ubah", "/api/v1/meetings/");
  if (!auth.ok) return auth.response;

  const id = await readId(params);
  if (id === null) return invalidIdProblem();
  const instance = `/api/v1/meetings/${id}/`;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = meetingPatchApiSchema.safeParse(body.data);
  if (!parsed.success) return validationProblem(parsed.error, instance);

  try {
    const updated = await getPrisma().$transaction(async (tx) => {
      await verifyActor(tx, auth.actor);
      return tx.meetingSession.update({
        where: { id, ...cakupanMeeting(auth.pengguna) },
        data: parsed.data,
        select: {
          id: true,
          sessionCode: true,
          title: true,
          createdAt: true,
          _count: { select: { segments: true } },
        },
      });
    });

    return Response.json(
      {
        id: updated.id,
        sessionCode: updated.sessionCode,
        title: updated.title,
        createdAt: updated.createdAt.toISOString(),
        segmentCount: updated._count.segments,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAccessDenied(error)) {
      return problem(401, "Unauthorized", {
        detail: "Session is no longer active. Please sign in again.",
        instance,
      });
    }
    if (isPrismaCode(error, "P2025")) {
      return meetingNotFoundProblem(id, instance, {
        userId: auth.pengguna.id,
        rute: "PATCH /api/v1/meetings/[id]/",
      });
    }
    if (isPrismaCode(error, "P2002")) {
      return problem(409, "Conflict", {
        detail: "Session code already exists in your library (case-sensitive).",
        instance,
      });
    }
    console.error("PATCH /api/v1/meetings/[id] failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance,
    });
  }
}

/** Deletes an empty meeting session; rejects sessions that still contain segments with 409. */
export async function DELETE(_request: Request, { params }: RouteCtx) {
  const auth = await requireApiPermission("meeting:hapus", "/api/v1/meetings/");
  if (!auth.ok) return auth.response;

  const id = await readId(params);
  if (id === null) return invalidIdProblem();
  const instance = `/api/v1/meetings/${id}/`;

  try {
    const result = await getPrisma().$transaction(async (tx) => {
      await verifyActor(tx, auth.actor);
      await tx.$queryRaw`SELECT id FROM "MeetingSession" WHERE id = ${id} AND "ownerId" = ${auth.pengguna.id} FOR UPDATE`;
      const existing = await tx.meetingSession.findUnique({
        where: { id, ...cakupanMeeting(auth.pengguna) },
        select: { id: true },
      });
      if (!existing) return { outcome: "not_found" as const };

      const segmentCount = await tx.transcriptSegment.count({
        where: { sessionId: id },
      });
      if (segmentCount > 0) {
        return { outcome: "conflict" as const, segmentCount };
      }

      await tx.meetingSession.delete({
        where: { id, ...cakupanMeeting(auth.pengguna) },
      });
      return { outcome: "deleted" as const };
    });

    if (result.outcome === "not_found") {
      return meetingNotFoundProblem(id, instance, {
        userId: auth.pengguna.id,
        rute: "DELETE /api/v1/meetings/[id]/",
      });
    }
    if (result.outcome === "conflict") {
      return problem(409, "Conflict", {
        detail: `Meeting session ${id} still has ${result.segmentCount} transcript segment(s).`,
        instance,
      });
    }
    return new Response(null, { status: 204, headers: NO_STORE_HEADERS });
  } catch (error) {
    if (isAccessDenied(error)) {
      return problem(401, "Unauthorized", {
        detail: "Session is no longer active. Please sign in again.",
        instance,
      });
    }
    if (isPrismaCode(error, "P2025")) {
      return meetingNotFoundProblem(id, instance, {
        userId: auth.pengguna.id,
        rute: "DELETE /api/v1/meetings/[id]/",
      });
    }
    if (isPrismaCode(error, "P2003")) {
      return problem(409, "Conflict", {
        detail: `Meeting session ${id} still has related transcript segments.`,
        instance,
      });
    }
    console.error("DELETE /api/v1/meetings/[id] failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance,
    });
  }
}
