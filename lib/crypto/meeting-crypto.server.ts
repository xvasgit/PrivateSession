import "server-only";
import type { MeetingCrypto } from "../meetings/repository";
import { signStoredReview } from "./review-signing.server";
import { meetingCipher, newMeetingKey } from "./transcript-encryption.server";

/** Kripto Tugas 3 crypto used by every app write path (Server Actions). */
export const meetingCrypto: MeetingCrypto = {
  cipherFor: meetingCipher,
  newMeetingKey,
  signReview: signStoredReview,
};
