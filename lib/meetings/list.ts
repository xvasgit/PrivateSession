import { z } from "zod";
import { cakupanMeeting, type Pengguna } from "../otorisasi";
import type { PrismaClient } from "../../generated/prisma/client";

export const MEETINGS_PER_PAGE = 20;

/** `?page=` of the library. Anything that is not a sensible page means page 1. */
export const libraryPage = z.coerce.number().int().min(1).max(100_000).catch(1);

/**
 * Segments per meeting, for these meetings only. Prisma's `_count` in a list
 * query first counts the segments of every user's meetings, so it gets slower
 * with data that is not even shown.
 */
export async function segmentCounts(
  db: Pick<PrismaClient, "transcriptSegment">,
  meetingIds: number[],
): Promise<Map<number, number>> {
  if (meetingIds.length === 0) return new Map();
  const groups = await db.transcriptSegment.groupBy({
    by: ["sessionId"],
    where: { sessionId: { in: meetingIds } },
    _count: { _all: true },
  });
  return new Map(groups.map((g) => [g.sessionId, g._count._all]));
}

/** One page of the owner's own meetings, newest first. */
export async function listMeetings(
  db: PrismaClient,
  owner: Pick<Pengguna, "id">,
  page: number,
) {
  const where = cakupanMeeting(owner);
  const [rows, total] = await Promise.all([
    db.meetingSession.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * MEETINGS_PER_PAGE,
      take: MEETINGS_PER_PAGE,
      select: { id: true, title: true, sessionCode: true, createdAt: true },
    }),
    db.meetingSession.count({ where }),
  ]);
  const counts = await segmentCounts(
    db,
    rows.map((row) => row.id),
  );
  return {
    total,
    meetings: rows.map((row) => ({
      ...row,
      segmentCount: counts.get(row.id) ?? 0,
    })),
  };
}
