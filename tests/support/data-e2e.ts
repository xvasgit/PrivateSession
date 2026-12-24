/** Synthetic E2E accounts and meetings, shared by prisma/seed-uji.ts and tests/e2e. */
export const AKUN_UJI = {
  pengguna1: { email: "pengguna1@uji.local", role: "MEMBER" },
  pengguna2: { email: "pengguna2@uji.local", role: "MEMBER" },
  admin: { email: "admin@uji.local", role: "ADMIN" },
} as const;
export type NamaAkun = keyof typeof AKUN_UJI;

export const MEETING_UJI = {
  pengguna1: {
    id: 9001,
    sessionCode: "UJI-9001",
    title: "Rapat perencanaan pengguna1",
  },
  pengguna2: {
    id: 9002,
    sessionCode: "UJI-9002",
    title: "Rapat rahasia pengguna2",
  },
} as const;

/** Session cookies saved by auth.setup.ts; the folder is ignored by Git. */
export const berkasSesi = (akun: NamaAkun) => `playwright/.auth/${akun}.json`;
export const TANPA_SESI = { cookies: [], origins: [] };
