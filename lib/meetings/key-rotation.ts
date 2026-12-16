/**
 * Kripto Tugas 3 Part B: key lifecycle operations on stored meetings.
 * Shared by scripts/keys.ts (operator CLI) and the database tests.
 *
 * - migrateLegacyMeetings: static-key rows -> own DEK (re-encrypts that meeting)
 * - rotateKek: re-wraps every DEK under the active KEK (no data re-encryption)
 * - rotateMeetingDek: new DEK for one meeting (compromise response; re-encrypts it)
 *
 * Each meeting is handled in its own transaction with its row locked, so a
 * failure leaves every meeting either fully old or fully new. Review
 * signatures cover the plaintext digest and stay valid across all three.
 */
import type { PrismaClient } from "../../generated/prisma/client";
import { newWrappedDek, rewrapDek, type KekRing } from "../crypto/envelope";
import { cipherForMeeting, type MeetingCipher } from "../crypto/meeting-cipher";

const TX = { timeout: 60000, maxWait: 10000 };

export async function keyStatus(db: PrismaClient) {
  const groups = await db.meetingSession.groupBy({
    by: ["dekKekId"],
    _count: { _all: true },
  });
  const byKek: Record<string, number> = {};
  let legacy = 0;
  for (const g of groups) {
    if (g.dekKekId === null) legacy += g._count._all;
    else byKek[g.dekKekId] = g._count._all;
  }
  return { legacy, byKek };
}

/** Re-encrypts one locked meeting from `from` to `to` (segments + review). */
async function reencrypt(
  tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0],
  meetingId: number,
  from: MeetingCipher,
  to: MeetingCipher,
) {
  const segments = await tx.transcriptSegment.findMany({
    where: { sessionId: meetingId },
  });
  for (const segment of segments) {
    const identity = { sessionId: meetingId, sequence: segment.sequence };
    const text = await from.openTranscript(segment, identity);
    await tx.transcriptSegment.update({
      where: { id: segment.id },
      data: await to.sealTranscript(text, identity),
    });
  }
  const row = await tx.meetingSession.findUniqueOrThrow({
    where: { id: meetingId },
  });
  let review = {};
  if (row.reviewCiphertext && row.reviewIv)
    review = await to.sealReview(
      await from.openReview({
        reviewCiphertext: row.reviewCiphertext,
        reviewIv: row.reviewIv,
      }),
    );
  return { segments: segments.length, review };
}

export async function migrateLegacyMeetings(
  db: PrismaClient,
  material: { ring: KekRing; legacyKey: CryptoKey },
) {
  const ids = await db.meetingSession.findMany({
    where: { dekKekId: null },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  let segments = 0;
  for (const { id } of ids)
    segments += await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "MeetingSession" WHERE id = ${id} FOR UPDATE`;
      const row = await tx.meetingSession.findUniqueOrThrow({ where: { id } });
      if (row.dekKekId !== null) return 0; // migrated concurrently
      const from = await cipherForMeeting(row, material);
      const wrapped = await newWrappedDek(material.ring, id);
      const to = await cipherForMeeting({ id, ...wrapped }, material);
      const done = await reencrypt(tx, id, from, to);
      await tx.meetingSession.update({
        where: { id, dekKekId: null },
        data: { ...wrapped, ...done.review },
      });
      return done.segments;
    }, TX);
  return { meetings: ids.length, segments };
}

export async function rotateKek(db: PrismaClient, ring: KekRing) {
  const rows = await db.meetingSession.findMany({
    where: { dekKekId: { not: null }, NOT: { dekKekId: ring.activeId } },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  for (const { id } of rows)
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "MeetingSession" WHERE id = ${id} FOR UPDATE`;
      const row = await tx.meetingSession.findUniqueOrThrow({ where: { id } });
      if (!row.dekWrapped || !row.dekIv || !row.dekKekId) return;
      if (row.dekKekId === ring.activeId) return;
      const next = await rewrapDek(
        {
          dekWrapped: row.dekWrapped,
          dekIv: row.dekIv,
          dekKekId: row.dekKekId,
        },
        ring,
        id,
      );
      await tx.meetingSession.update({
        where: { id, dekKekId: row.dekKekId },
        data: next,
      });
    }, TX);
  return { rewrapped: rows.length };
}

export async function rotateMeetingDek(
  db: PrismaClient,
  ring: KekRing,
  meetingId: number,
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "MeetingSession" WHERE id = ${meetingId} FOR UPDATE`;
    const row = await tx.meetingSession.findUniqueOrThrow({
      where: { id: meetingId },
    });
    if (row.dekKekId === null)
      throw new Error("Migrate legacy meetings before rotating their DEK.");
    const from = await cipherForMeeting(row, { ring });
    const wrapped = await newWrappedDek(ring, meetingId);
    const to = await cipherForMeeting({ id: meetingId, ...wrapped }, { ring });
    const done = await reencrypt(tx, meetingId, from, to);
    await tx.meetingSession.update({
      where: { id: meetingId },
      data: { ...wrapped, ...done.review },
    });
    return { segments: done.segments };
  }, TX);
}
