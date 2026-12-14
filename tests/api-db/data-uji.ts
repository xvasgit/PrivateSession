import { getPrisma } from "../../lib/prisma";
import { peranDari, type Pengguna } from "../../lib/otorisasi";
import { fixtureActor, fixtureUser } from "../support/auth-fixtures";
import { resetDatabase } from "./helpers";

/** Real synthetic user + session rows, so verifyActor() inside mutations passes. */
async function buatPengguna(
  role: "MEMBER" | "ADMIN",
  wajibGantiSandi = false,
): Promise<Pengguna> {
  const db = getPrisma();
  const user = await fixtureUser(db, role, wajibGantiSandi);
  const actor = await fixtureActor(db, user.id);
  return {
    id: user.id,
    peran: peranDari(user.role),
    sesiId: actor.sessionId,
    wajibGantiSandi,
  };
}

/**
 * Two MEMBERs (A, B), one ADMIN, one ADMIN that still has an initial password,
 * and one empty meeting owned by A. Runs only on the *_test database (setup.ts).
 */
export async function buatDataUji() {
  await resetDatabase();
  const A = await buatPengguna("MEMBER");
  const B = await buatPengguna("MEMBER");
  const ADMIN = await buatPengguna("ADMIN");
  const SANDI_AWAL = await buatPengguna("ADMIN", true);
  const meeting = await getPrisma().meetingSession.create({
    data: { ownerId: A.id, sessionCode: "UJI-A", title: "Rapat sintetis A" },
  });
  return { A, B, ADMIN, SANDI_AWAL, meetingId: meeting.id };
}
