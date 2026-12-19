import { requireApiPermission } from "../../../../../../lib/api/auth.server";
import {
  invalidIdProblem,
  meetingNotFoundProblem,
  NO_STORE_HEADERS,
  problem,
  readId,
} from "../../../../../../lib/api/problem";
import { meetingCipher } from "../../../../../../lib/crypto/transcript-encryption.server";
import { cakupanMeeting } from "../../../../../../lib/otorisasi";
import { getPrisma } from "../../../../../../lib/prisma";

type RouteCtx = { params: Promise<{ id: string }> };

/** Returns ordered, authenticated/decrypted transcript segments for an owner's meeting. */
export async function GET(_request: Request, { params }: RouteCtx) {
  const auth = await requireApiPermission("segmen:baca", "/api/v1/meetings/");
  if (!auth.ok) return auth.response;

  const id = await readId(params);
  if (id === null) return invalidIdProblem();
  const instance = `/api/v1/meetings/${id}/segments/`;

  try {
    const meeting = await getPrisma().meetingSession.findUnique({
      where: { id, ...cakupanMeeting(auth.pengguna) },
      select: {
        id: true,
        dekWrapped: true,
        dekIv: true,
        dekKekId: true,
        segments: {
          orderBy: { sequence: "asc" },
          select: {
            id: true,
            sessionId: true,
            sequence: true,
            contentCiphertext: true,
            iv: true,
            createdAt: true,
          },
        },
      },
    });
    if (!meeting)
      return meetingNotFoundProblem(id, instance, {
        userId: auth.pengguna.id,
        rute: "GET /api/v1/meetings/[id]/segments/",
      });

    // One DEK per meeting; if it cannot be unwrapped, every segment fails closed.
    const cipher = await meetingCipher(meeting).catch(() => null);
    const data = await Promise.all(
      meeting.segments.map(async (segment) => {
        try {
          if (!cipher) throw new Error("Meeting key unavailable.");
          const content = await cipher.openTranscript(
            { contentCiphertext: segment.contentCiphertext, iv: segment.iv },
            { sessionId: segment.sessionId, sequence: segment.sequence },
          );
          return {
            id: segment.id,
            sequence: segment.sequence,
            createdAt: segment.createdAt.toISOString(),
            status: "ok" as const,
            content,
          };
        } catch {
          return {
            id: segment.id,
            sequence: segment.sequence,
            createdAt: segment.createdAt.toISOString(),
            status: "unreadable" as const,
            content: null,
          };
        }
      }),
    );

    return Response.json({ data }, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    console.error("GET /api/v1/meetings/[id]/segments failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance,
    });
  }
}
