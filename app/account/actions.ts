"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ambilSesi } from "../../lib/dal";
import { aktorDari, boleh, type Izin } from "../../lib/otorisasi";
import {
  createMember,
  updateProfile,
  setMemberStatus,
} from "../../lib/auth/accounts";
import { getPrisma } from "../../lib/prisma";
import type { AccountFormState } from "../../lib/auth/schemas";

/** Access-matrix permission for each account form operation. */
const IZIN_OPERASI = {
  createMember: "akun:buat-anggota",
  profile: "profil:ubah",
  status: "akun:ubah-status-anggota",
} as const satisfies Record<string, Izin>;

export async function accountCommand(
  _previous: AccountFormState,
  form: FormData,
): Promise<AccountFormState> {
  // 1. session, 2. permission, 3. validation and mutation (re-verified in the transaction).
  const p = await ambilSesi();
  if (!p || p.wajibGantiSandi)
    return {
      message: "Please sign in and replace your initial password first.",
    };
  const { operation, ...input } = Object.fromEntries(
    [...form.entries()].filter(([key]) => !key.startsWith("$ACTION_")),
  );
  if (
    typeof operation !== "string" ||
    !Object.hasOwn(IZIN_OPERASI, operation) ||
    !boleh(p, IZIN_OPERASI[operation as keyof typeof IZIN_OPERASI])
  )
    return { message: "This operation is not available." };
  const actor = aktorDari(p);
  try {
    if (operation === "createMember")
      await createMember(getPrisma(), actor, input);
    else if (operation === "profile")
      await updateProfile(getPrisma(), actor, input);
    else if (operation === "status")
      await setMemberStatus(getPrisma(), actor, input);
    else return { message: "This operation is not available." };
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        message: "Check the fields.",
        fieldErrors: z.flattenError(error).fieldErrors,
      };
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    )
      return {
        message: "This email is unavailable.",
        fieldErrors: { email: ["This email is unavailable."] },
      };
    return {
      message: "This operation is not available. Check your access or retry.",
    };
  }
  revalidatePath("/", "layout");
  return {
    success: true,
    message:
      operation === "createMember"
        ? "Member created. Share the initial password privately; replacement is required on first sign-in."
        : "Changes saved.",
  };
}
