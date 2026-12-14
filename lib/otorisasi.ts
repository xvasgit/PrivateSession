/**
 * Module 10 access matrix, kept as data. Server-independent so it is easy to test.
 *
 * Deny by default: a permission that is not listed, or a subject that is not
 * listed for it, is refused. Roles get only what they need (least privilege).
 * File and function names follow the Module 10 handout for traceability.
 */
import type { Actor } from "./auth/authorization";

export type Peran = "MEMBER" | "ADMIN";
/** Guests (no session) and accounts that still must replace their initial password. */
type Subjek = Peran | "TAMU";

export type Pengguna = {
  id: string;
  peran: Peran;
  /** Better Auth session row id, re-verified inside mutation transactions. */
  sesiId: string;
  /** Initial passwords grant nothing beyond guest access until replaced. */
  wajibGantiSandi: boolean;
};

const SEMUA_PERAN = ["MEMBER", "ADMIN"] as const;
const PUBLIK = ["TAMU", "MEMBER", "ADMIN"] as const;
const ADMIN_SAJA = ["ADMIN"] as const;

// Matrix: permissions that are not listed are denied.
// There is deliberately no "meeting:kelola-semua": no role, ADMIN included,
// may read or change another user's meetings or encrypted transcripts.
const IZIN = {
  "cuaca:baca": PUBLIK,
  "template:baca": PUBLIK,
  "template:buat": ADMIN_SAJA,
  "template:ubah": ADMIN_SAJA,
  "template:hapus": ADMIN_SAJA,
  "meeting:daftar": SEMUA_PERAN,
  "meeting:buat": SEMUA_PERAN,
  "meeting:baca": SEMUA_PERAN,
  "meeting:ubah": SEMUA_PERAN,
  "meeting:hapus": SEMUA_PERAN,
  "segmen:baca": SEMUA_PERAN,
  "segmen:kelola": SEMUA_PERAN,
  "profil:ubah": SEMUA_PERAN,
  "akun:buat-anggota": ADMIN_SAJA,
  "akun:ubah-status-anggota": ADMIN_SAJA,
  "pengguna:lihat": ADMIN_SAJA,
} as const satisfies Record<string, readonly Subjek[]>;

export type Izin = keyof typeof IZIN;
export const DAFTAR_IZIN = Object.keys(IZIN) as Izin[];

/** Unknown or missing role values map to the least-privileged role. */
export function peranDari(role: unknown): Peran {
  return role === "ADMIN" ? "ADMIN" : "MEMBER";
}

export function boleh(p: Pengguna | null, izin: Izin): boolean {
  const subjek: Subjek = !p || p.wajibGantiSandi ? "TAMU" : p.peran;
  const diizinkan: readonly Subjek[] | undefined = Object.hasOwn(IZIN, izin)
    ? IZIN[izin]
    : undefined;
  return diizinkan?.includes(subjek) ?? false;
}

/**
 * Ownership scope for MeetingSession queries. Every role sees only its own
 * meetings, so the filter never depends on the role.
 */
export function cakupanMeeting(p: Pick<Pengguna, "id">): { ownerId: string } {
  return { ownerId: p.id };
}

/** The session identity that verifyActor() re-checks under a row lock. */
export function aktorDari(p: Pengguna): Actor {
  return { userId: p.id, sessionId: p.sesiId };
}
