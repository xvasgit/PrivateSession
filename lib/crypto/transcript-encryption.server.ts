import "server-only";
import { newWrappedDek, parseKekRing } from "./envelope";
import {
  cipherForMeeting,
  type MeetingKeyMaterial,
  type MeetingKeyRow,
} from "./meeting-cipher";
import { importTranscriptKey } from "./transcript-encryption";

let materialPromise: Promise<MeetingKeyMaterial> | undefined;
function keyMaterial() {
  // Read only on first use. Configuration changes require a process restart.
  return (materialPromise ??= (async () => ({
    ring: process.env.DATA_KEKS
      ? await parseKekRing(process.env.DATA_KEKS, process.env.DATA_KEK_ACTIVE)
      : undefined,
    // Pre-envelope static key: only read while legacy rows still need it.
    legacyKey: process.env.DATA_ENCRYPTION_KEY
      ? await importTranscriptKey(process.env.DATA_ENCRYPTION_KEY)
      : undefined,
  }))());
}

/** The cipher for one meeting: its own DEK, or the legacy key if not migrated. */
export async function meetingCipher(row: MeetingKeyRow) {
  return cipherForMeeting(row, await keyMaterial());
}

export const KEYS_NOT_CONFIGURED =
  "Meeting encryption keys are not configured (DATA_KEKS, DATA_KEK_ACTIVE).";

/** A fresh DEK for a new meeting, wrapped under the active KEK. */
export async function newMeetingKey(meetingId: number) {
  const { ring } = await keyMaterial();
  if (!ring) throw new Error(KEYS_NOT_CONFIGURED);
  return newWrappedDek(ring, meetingId);
}
