import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  isAccessDenied,
  requireApiPermission,
} from "../../../../lib/api/auth.server";
import {
  isPrismaCode,
  NO_STORE_HEADERS,
  problem,
  readJson,
  validationProblem,
} from "../../../../lib/api/problem";
import { verifyActor } from "../../../../lib/auth/authorization";
import {
  KEYS_NOT_CONFIGURED,
  newMeetingKey,
} from "../../../../lib/crypto/transcript-encryption.server";
import {
  meetingCreateApiSchema,
  meetingListQuerySchema,
} from "../../../../lib/meetings/schema";
import { segmentCounts } from "../../../../lib/meetings/list";
import { cakupanMeeting } from "../../../../lib/otorisasi";
import { getPrisma } from "../../../../lib/prisma";

const COLLECTION_INSTANCE = "/api/v1/meetings/";

/** Lists owner-scoped meeting sessions with bounded pagination and optional search. */
export async function GET(request: NextRequest) {
  const auth = await requireApiPermission(
    "meeting:daftar",
    COLLECTION_INSTANCE,
  );
  if (!auth.ok) return auth.response;

  const query = meetingListQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!query.success) {
    return problem(400, "Bad Request", {
      detail: "Query parameters are invalid.",
      instance: COLLECTION_INSTANCE,
      errors: z.flattenError(query.error).fieldErrors,
    });
  }

  const { page, limit } = query.data;
  // Prisma passes LIKE wildcards through; the search box means literal text.
  const q = query.data.q?.replace(/[\\%_]/g, "\\$&");
  const where = {
    ...cakupanMeeting(auth.pengguna),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" as const } },
            { sessionCode: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  try {
    const prisma = getPrisma();
    const [rows, total] = await prisma.$transaction([
      prisma.meetingSession.findMany({
        where,
        orderBy: { id: "asc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          sessionCode: true,
          title: true,
          createdAt: true,
        },
      }),
      prisma.meetingSession.count({ where }),
    ]);
    const counts = await segmentCounts(
      prisma,
      rows.map((row) => row.id),
    );

    return Response.json(
      {
        data: rows.map((row) => ({
          id: row.id,
          sessionCode: row.sessionCode,
          title: row.title,
          createdAt: row.createdAt.toISOString(),
          segmentCount: counts.get(row.id) ?? 0,
        })),
        meta: { page, limit, total },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    console.error("GET /api/v1/meetings failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance: COLLECTION_INSTANCE,
    });
  }
}

/** Creates a new MeetingSession owned by the authenticated actor. */
export async function POST(request: Request) {
  const auth = await requireApiPermission("meeting:buat", COLLECTION_INSTANCE);
  if (!auth.ok) return auth.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = meetingCreateApiSchema.safeParse(body.data);
  if (!parsed.success) {
    return validationProblem(parsed.error, COLLECTION_INSTANCE);
  }

  try {
    const created = await getPrisma().$transaction(async (tx) => {
      await verifyActor(tx, auth.actor);
      const row = await tx.meetingSession.create({
        data: {
          // The owner always comes from the session, never from the body.
          ownerId: auth.pengguna.id,
          sessionCode: parsed.data.sessionCode,
          title: parsed.data.title,
        },
        select: {
          id: true,
          sessionCode: true,
          title: true,
          createdAt: true,
        },
      });
      // Kripto Part B: same rule as the Server Action, every new meeting gets its
      // own wrapped DEK in the same transaction (no key, no meeting).
      await tx.meetingSession.update({
        where: { id: row.id },
        data: await newMeetingKey(row.id),
      });
      return row;
    });

    return Response.json(
      {
        id: created.id,
        sessionCode: created.sessionCode,
        title: created.title,
        createdAt: created.createdAt.toISOString(),
        segmentCount: 0,
      },
      {
        status: 201,
        headers: {
          Location: `/api/v1/meetings/${created.id}/`,
          ...NO_STORE_HEADERS,
        },
      },
    );
  } catch (error) {
    if (isAccessDenied(error)) {
      return problem(401, "Unauthorized", {
        detail: "Session is no longer active. Please sign in again.",
        instance: COLLECTION_INSTANCE,
      });
    }
    if (isPrismaCode(error, "P2002")) {
      return problem(409, "Conflict", {
        detail: "Session code already exists in your library (case-sensitive).",
        instance: COLLECTION_INSTANCE,
      });
    }
    if (error instanceof Error && error.message === KEYS_NOT_CONFIGURED) {
      console.error("POST /api/v1/meetings: meeting encryption keys missing.");
      return problem(503, "Service Unavailable", {
        detail: "Meeting encryption is not available. No meeting was created.",
        instance: COLLECTION_INSTANCE,
      });
    }
    console.error("POST /api/v1/meetings failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance: COLLECTION_INSTANCE,
    });
  }
}
