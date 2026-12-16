import { verifyActor, type Actor } from "../auth/authorization";
import { cakupanMeeting } from "../otorisasi";
import type { PrismaClient } from "../../generated/prisma/client";
import type { MeetingCommand } from "./schema";
import type { MeetingReview } from "./review";
import type { EncryptedReview } from "../crypto/review-encryption";
import type {
  EncryptedSegment,
  SegmentIdentity,
} from "../crypto/transcript-encryption";
import type { MeetingCipher, MeetingKeyRow } from "../crypto/meeting-cipher";
import type { WrappedDek } from "../crypto/envelope";

/** Legacy single-key sealing (kept for the Tugas 2 lab scripts and unit tests). */
type Seal = (
  text: string,
  identity: SegmentIdentity,
) => Promise<EncryptedSegment>;

/**
 * Kripto Tugas 3: per-meeting envelope encryption (KEK -> DEK) plus Ed25519
 * signing of saved reviews. Supplied by the app; tests may pass fakes.
 */
export type MeetingCrypto = {
  cipherFor(row: MeetingKeyRow): Promise<MeetingCipher>;
  newMeetingKey(meetingId: number): Promise<WrappedDek>;
  signReview(input: {
    meetingId: number;
    ownerId: string;
    review: MeetingReview;
  }): Promise<{
    reviewSignature: Uint8Array<ArrayBuffer>;
    reviewSignedAt: Date;
    reviewSigningKeyId: string;
  }>;
};

const NO_REVIEW = {
  reviewCiphertext: null,
  reviewIv: null,
  reviewSignature: null,
  reviewSignedAt: null,
  reviewSigningKeyId: null,
};

/** Called only after authentication and validation. Also shared by local DB tests. */
export async function mutateMeeting(
  db: PrismaClient,
  actor: Actor,
  keys: Seal | MeetingCrypto,
  command: MeetingCommand,
  reviewCrypto?: {
    seal: (review: MeetingReview, id: number) => Promise<EncryptedReview>;
    open: (record: EncryptedReview, id: number) => Promise<MeetingReview>;
  },
): Promise<string> {
  return db.$transaction(async (tx) => {
    await verifyActor(tx, actor);
    // Ownership is part of every query; another user's id behaves as "not found".
    const milik = cakupanMeeting({ id: actor.userId });
    const meetingId =
      "sessionId" in command
        ? command.sessionId
        : "id" in command
          ? command.id
          : undefined;
    let meeting: MeetingKeyRow | undefined;
    if (meetingId !== undefined) {
      await tx.$queryRaw`SELECT id FROM "MeetingSession" WHERE id = ${meetingId} AND "ownerId" = ${actor.userId} FOR UPDATE`;
      meeting = await tx.meetingSession.findUniqueOrThrow({
        where: { id: meetingId, ...milik },
      });
    }
    // Legacy mode: one static key for everything. Envelope mode: the meeting's own DEK.
    const envelope = typeof keys === "function" ? undefined : keys;
    const seal = async (text: string, identity: SegmentIdentity) => {
      if (!envelope) return (keys as Seal)(text, identity);
      if (!meeting) throw new Error("Meeting key is unavailable.");
      return (await envelope.cipherFor(meeting)).sealTranscript(text, identity);
    };
    switch (command.operation) {
      case "saveReview": {
        if (envelope) {
          // Authenticate the stored review, then seal and sign the new one atomically.
          const row = await tx.meetingSession.findUniqueOrThrow({
            where: { id: command.id, ...milik },
          });
          const cipher = await envelope.cipherFor(row);
          if (row.reviewCiphertext !== null || row.reviewIv !== null) {
            if (!row.reviewCiphertext || !row.reviewIv)
              throw new Error("Incomplete review.");
            await cipher.openReview({
              reviewCiphertext: row.reviewCiphertext,
              reviewIv: row.reviewIv,
            });
          }
          const review = {
            summary: command.summary,
            insights: command.insights,
            followUps: command.followUps,
          };
          const data = Object.values(review).some(Boolean)
            ? {
                ...(await cipher.sealReview(review)),
                ...(await envelope.signReview({
                  meetingId: row.id,
                  ownerId: actor.userId,
                  review,
                })),
              }
            : NO_REVIEW;
          await tx.meetingSession.update({
            where: { id: command.id, ...milik },
            data,
          });
          return `/meetings/${command.id}/`;
        }
        if (!reviewCrypto) throw new Error("Review encryption is unavailable.");
        {
          // Serialize review writes; authenticate stored content before replacing it.
          await tx.$queryRaw`SELECT id FROM "MeetingSession" WHERE id = ${command.id} FOR UPDATE`;
          const row = await tx.meetingSession.findUniqueOrThrow({
            where: { id: command.id, ...milik },
          });
          if (row.reviewCiphertext !== null || row.reviewIv !== null) {
            if (!row.reviewCiphertext || !row.reviewIv)
              throw new Error("Incomplete review.");
            await reviewCrypto.open(
              {
                reviewCiphertext: row.reviewCiphertext,
                reviewIv: row.reviewIv,
              },
              row.id,
            );
          }
          const review = {
            summary: command.summary,
            insights: command.insights,
            followUps: command.followUps,
          };
          const data = Object.values(review).some(Boolean)
            ? await reviewCrypto.seal(review, command.id)
            : { reviewCiphertext: null, reviewIv: null };
          await tx.meetingSession.update({
            where: { id: command.id, ...milik },
            data,
          });
        }
        return `/meetings/${command.id}/`;
      }
      case "createMeeting": {
        const row = await tx.meetingSession.create({
          data: {
            ownerId: actor.userId,
            sessionCode: command.sessionCode,
            title: command.title,
          },
        });
        // The DEK wrap is bound to the new id; if key setup fails, nothing is created.
        if (envelope)
          await tx.meetingSession.update({
            where: { id: row.id, ...milik },
            data: await envelope.newMeetingKey(row.id),
          });
        return `/meetings/${row.id}/`;
      }
      case "updateMeeting":
        await tx.meetingSession.update({
          where: { id: command.id, ...milik },
          data: { sessionCode: command.sessionCode, title: command.title },
        });
        return `/meetings/${command.id}/`;
      case "deleteMeeting":
        await tx.meetingSession.delete({
          where: { id: command.id, ...milik },
        });
        return "/meetings/";
      case "deleteAll":
        await tx.transcriptSegment.deleteMany({
          where: { sessionId: command.id, session: milik },
        });
        await tx.meetingSession.delete({
          where: { id: command.id, ...milik },
        });
        return "/meetings/";
      case "createSegment": {
        await tx.meetingSession.findUniqueOrThrow({
          where: { id: command.sessionId, ...milik },
        });
        const encrypted = await seal(command.content, command);
        await tx.transcriptSegment.create({
          data: {
            sessionId: command.sessionId,
            sequence: command.sequence,
            ...encrypted,
          },
        });
        return `/meetings/${command.sessionId}/`;
      }
      case "updateSegment": {
        const row = await tx.transcriptSegment.findUniqueOrThrow({
          where: {
            id: command.id,
            sessionId: command.sessionId,
            session: milik,
          },
        });
        const encrypted = await seal(command.content, row);
        await tx.transcriptSegment.update({
          where: {
            id: command.id,
            sessionId: command.sessionId,
            session: milik,
          },
          data: encrypted,
        });
        return `/meetings/${command.sessionId}/`;
      }
      case "deleteSegment":
        await tx.transcriptSegment.delete({
          where: {
            id: command.id,
            sessionId: command.sessionId,
            session: milik,
          },
        });
        return `/meetings/${command.sessionId}/`;
    }
  });
}
