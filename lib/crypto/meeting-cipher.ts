import { unwrapDek, type KekRing } from "./envelope";
import {
  decryptReview,
  encryptReview,
  type EncryptedReview,
} from "./review-encryption";
import {
  decryptTranscript,
  encryptTranscript,
  type EncryptedSegment,
  type SegmentIdentity,
} from "./transcript-encryption";
import type { MeetingReview } from "../meetings/review";

/** The key columns of a MeetingSession row (all null = legacy static-key row). */
export type MeetingKeyRow = {
  id: number;
  dekWrapped: Uint8Array<ArrayBuffer> | null;
  dekIv: Uint8Array<ArrayBuffer> | null;
  dekKekId: string | null;
};

export type MeetingKeyMaterial = {
  /** Required for envelope rows and for creating new meetings. */
  ring?: KekRing;
  /** Pre-envelope DATA_ENCRYPTION_KEY; only needed while legacy rows remain. */
  legacyKey?: CryptoKey;
};

/** Seals and opens one meeting's data with the key that belongs to it. */
export type MeetingCipher = {
  readonly kind: "envelope" | "legacy";
  sealTranscript(
    text: string,
    identity: SegmentIdentity,
  ): Promise<EncryptedSegment>;
  openTranscript(
    record: EncryptedSegment,
    identity: SegmentIdentity,
  ): Promise<string>;
  sealReview(review: MeetingReview): Promise<EncryptedReview>;
  openReview(record: EncryptedReview): Promise<MeetingReview>;
};

function cipher(
  kind: MeetingCipher["kind"],
  key: CryptoKey,
  meetingId: number,
): MeetingCipher {
  const own = (identity: SegmentIdentity) => {
    // A cipher is bound to one meeting: never seal or open another meeting's rows.
    if (identity.sessionId !== meetingId)
      throw new Error("Segment does not belong to this meeting.");
    return identity;
  };
  // async: every failure surfaces as a rejected promise, never a sync throw.
  return {
    kind,
    sealTranscript: async (text, identity) =>
      encryptTranscript(text, key, own(identity)),
    openTranscript: async (record, identity) =>
      decryptTranscript(record, key, own(identity)),
    sealReview: async (review) => encryptReview(review, key, meetingId),
    openReview: async (record) => decryptReview(record, key, meetingId),
  };
}

export async function cipherForMeeting(
  row: MeetingKeyRow,
  material: MeetingKeyMaterial,
): Promise<MeetingCipher> {
  const set = [row.dekWrapped, row.dekIv, row.dekKekId].filter(
    (v) => v !== null,
  ).length;
  if (set === 3) {
    if (!material.ring)
      throw new Error("The meeting key could not be unwrapped.");
    const dek = await unwrapDek(
      {
        dekWrapped: row.dekWrapped!,
        dekIv: row.dekIv!,
        dekKekId: row.dekKekId!,
      },
      material.ring,
      row.id,
    );
    return cipher("envelope", dek, row.id);
  }
  if (set === 0) {
    if (!material.legacyKey)
      throw new Error("The legacy data key is not configured.");
    return cipher("legacy", material.legacyKey, row.id);
  }
  // Half-written key columns are never guessed around.
  throw new Error("Incomplete meeting key.");
}
