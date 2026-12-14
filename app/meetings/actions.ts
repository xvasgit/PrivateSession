"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ambilSesi } from "../../lib/dal";
import { aktorDari, boleh, type Izin } from "../../lib/otorisasi";
import { getPrisma } from "../../lib/prisma";
import {
  sealTranscript,
  sealReview,
  openReview,
} from "../../lib/crypto/transcript-encryption.server";
import {
  commands,
  type MeetingCommand,
  type MeetingFormState,
} from "../../lib/meetings/schema";
import { mutateMeeting } from "../../lib/meetings/repository";
import { meetingError } from "../../lib/meetings/errors";

/** Access-matrix permission for each meeting form operation. */
const IZIN_OPERASI: Record<MeetingCommand["operation"], Izin> = {
  createMeeting: "meeting:buat",
  updateMeeting: "meeting:ubah",
  saveReview: "meeting:ubah",
  deleteMeeting: "meeting:hapus",
  deleteAll: "meeting:hapus",
  createSegment: "segmen:kelola",
  updateSegment: "segmen:kelola",
  deleteSegment: "segmen:kelola",
};

function izinUntuk(operation: FormDataEntryValue | null): Izin | null {
  return typeof operation === "string" && Object.hasOwn(IZIN_OPERASI, operation)
    ? IZIN_OPERASI[operation as MeetingCommand["operation"]]
    : null;
}

export async function saveMeetingCommand(
  _previous: MeetingFormState,
  form: FormData,
): Promise<MeetingFormState> {
  // 1. session, 2. permission, 3. validation, 4. owner-scoped mutation.
  const p = await ambilSesi();
  if (!p) return { message: "Please sign in again. No change was made." };
  const izin = izinUntuk(form.get("operation"));
  if (!izin || !boleh(p, izin))
    return { message: "This operation is not available. No change was made." };
  const parsed = commands.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return {
      message: "Check the meeting fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  let destination: string;
  try {
    destination = await mutateMeeting(
      getPrisma(),
      aktorDari(p),
      sealTranscript,
      parsed.data,
      { seal: sealReview, open: openReview },
    );
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? error.code
        : undefined;
    if (
      (parsed.data.operation === "deleteMeeting" ||
        parsed.data.operation === "deleteAll") &&
      code === "P2025"
    ) {
      console.error("Meeting deletion failed: P2025 (record not found).");
      throw new Error(
        "The meeting could not be deleted because it no longer exists.",
      );
    }
    // Never log database errors: their metadata can contain submitted values.
    return meetingError(error, parsed.data.operation);
  }
  revalidatePath("/meetings", "layout");
  if (parsed.data.operation === "saveReview")
    return { message: "Review saved." };
  if (parsed.data.operation === "updateMeeting" && !parsed.data.returnToDetail)
    return { message: "Meeting changes saved." };
  redirect(destination);
}
