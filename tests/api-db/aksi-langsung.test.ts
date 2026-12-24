import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));
// Only the session read is replaced. The matrix, queries and verifyActor() are real.
vi.mock("../../lib/dal", () => ({ ambilSesi: vi.fn() }));

import { accountCommand } from "../../app/account/actions";
import { saveMeetingCommand } from "../../app/meetings/actions";
import { ambilSesi } from "../../lib/dal";
import type { Pengguna } from "../../lib/otorisasi";
import { getPrisma } from "../../lib/prisma";
import { buatDataUji } from "./data-uji";

type Siapa = "tamu" | "A" | "B" | "ADMIN";
let data: Awaited<ReturnType<typeof buatDataUji>>;
let id = "";

const sebagai = (siapa: Siapa) => {
  const p: Pengguna | null = siapa === "tamu" ? null : data[siapa];
  vi.mocked(ambilSesi).mockResolvedValue(p);
};
/** Builds the POST body an attacker would send without opening the page. */
const form = (values: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};
const meeting = () =>
  getPrisma().meetingSession.findUnique({
    where: { id: Number(id) },
    include: { _count: { select: { segments: true } } },
  });

beforeEach(async () => {
  data = await buatDataUji();
  id = String(data.meetingId);
});

describe("Server Action saveMeetingCommand called directly", () => {
  const ubah = () =>
    saveMeetingCommand(
      {},
      form({
        operation: "updateMeeting",
        id, // hidden input changed to A's meeting id
        sessionCode: "UJI-A",
        title: "Diambil alih",
        returnToDetail: "false",
      }),
    );

  it.each<[string, Siapa, string, string]>([
    ["tanpa sesi", "tamu", "Please sign in again", "Rapat sintetis A"],
    ["pengguna lain (IDOR)", "B", "no longer available", "Rapat sintetis A"],
    ["ADMIN bukan pemilik", "ADMIN", "no longer available", "Rapat sintetis A"],
    ["pemilik", "A", "Meeting changes saved.", "Diambil alih"],
  ])("updateMeeting: %s (%s)", async (_nama, siapa, pesan, judul) => {
    sebagai(siapa);
    expect((await ubah()).message).toContain(pesan);
    expect((await meeting())?.title).toBe(judul);
  });

  it("B cannot add a transcript segment to A's meeting", async () => {
    sebagai("B");
    const hasil = await saveMeetingCommand(
      {},
      form({
        operation: "createSegment",
        sessionId: id,
        sequence: "1",
        content: "Segmen sisipan sintetis.",
      }),
    );
    expect(hasil.message).toContain("no longer available");
    expect((await meeting())?._count.segments).toBe(0);
  });

  it("B cannot delete A's meeting; the row stays", async () => {
    sebagai("B");
    await expect(
      saveMeetingCommand(
        {},
        form({ operation: "deleteAll", id, confirmation: "true" }),
      ),
    ).rejects.toThrow("could not be deleted");
    expect(await meeting()).not.toBeNull();
  });
});

describe("transcript segments: only the meeting owner can change them", () => {
  const segmen = () =>
    getPrisma().transcriptSegment.findMany({ orderBy: { id: "asc" } });
  const kirim = (values: Record<string, string>) =>
    saveMeetingCommand({}, form(values));
  let segmenA = "";
  let meetingB = "";

  beforeEach(async () => {
    sebagai("A");
    await expect(
      kirim({
        operation: "createSegment",
        sessionId: id,
        sequence: "1",
        content: "Transkrip sintetis A.",
      }),
    ).rejects.toThrow(`REDIRECT:/meetings/${id}/`);
    segmenA = String((await segmen())[0].id);
    const milikB = await getPrisma().meetingSession.create({
      data: {
        ownerId: data.B.id,
        sessionCode: "UJI-B",
        title: "Rapat sintetis B",
      },
    });
    meetingB = String(milikB.id);
  });

  // B tries A's meeting id, then B's own meeting id with A's segment id.
  it.each(["A", "B"])(
    "B cannot edit or delete A's segment through meeting %s",
    async (lewat) => {
      const sessionId = lewat === "A" ? id : meetingB;
      const sebelum = await segmen();
      sebagai("B");
      const perintahB: Record<string, string>[] = [
        { operation: "updateSegment", content: "Diubah oleh B." },
        { operation: "deleteSegment", confirmation: "true" },
      ];
      for (const perintah of perintahB)
        expect(
          (await kirim({ ...perintah, id: segmenA, sessionId })).message,
        ).toContain("no longer available");
      expect(await segmen()).toEqual(sebelum);
    },
  );

  it("the owner edits (new IV, still ciphertext) and deletes a segment", async () => {
    const [sebelum] = await segmen();
    await expect(
      kirim({
        operation: "updateSegment",
        id: segmenA,
        sessionId: id,
        content: "Transkrip sintetis baru.",
      }),
    ).rejects.toThrow(`REDIRECT:/meetings/${id}/`);
    const [sesudah] = await segmen();
    expect(sesudah.iv).not.toEqual(sebelum.iv);
    expect(
      Buffer.from(sesudah.contentCiphertext).includes("Transkrip sintetis"),
    ).toBe(false);
    await expect(
      kirim({
        operation: "deleteSegment",
        id: segmenA,
        sessionId: id,
        confirmation: "true",
      }),
    ).rejects.toThrow(`REDIRECT:/meetings/${id}/`);
    expect(await segmen()).toEqual([]);
  });
});

describe("Server Action accountCommand called directly", () => {
  const status = (target: string, value: "ACTIVE" | "DISABLED") =>
    accountCommand(
      {},
      form({ operation: "status", userId: target, status: value }),
    );

  it("MEMBER cannot create a member account", async () => {
    sebagai("A");
    const sebelum = await getPrisma().user.count();
    const hasil = await accountCommand(
      {},
      form({
        operation: "createMember",
        name: "Anggota Sisipan",
        email: "sisipan@example.invalid",
        password: "kata-sandi-sintetis-123",
      }),
    );
    expect(hasil.message).toBe("This operation is not available.");
    expect(await getPrisma().user.count()).toBe(sebelum);
  });

  it.each<[string, Siapa, string, string, number]>([
    ["MEMBER menonaktifkan anggota lain", "A", "not available", "ACTIVE", 1],
    ["ADMIN menonaktifkan anggota", "ADMIN", "Changes saved.", "DISABLED", 0],
  ])("%s", async (_nama, siapa, pesan, statusB, sesiB) => {
    sebagai(siapa);
    expect((await status(data.B.id, "DISABLED")).message).toContain(pesan);
    const b = await getPrisma().user.findUniqueOrThrow({
      where: { id: data.B.id },
      include: { _count: { select: { sessions: true } } },
    });
    expect(b.status).toBe(statusB);
    expect(b._count.sessions).toBe(sesiB);
  });

  it("ADMIN creates a MEMBER with a hashed, initial password", async () => {
    sebagai("ADMIN");
    const hasil = await accountCommand(
      {},
      form({
        operation: "createMember",
        name: "Anggota Sintetis",
        email: "anggota@example.invalid",
        password: "kata-sandi-sintetis-123",
      }),
    );
    expect(hasil.success).toBe(true);
    const baru = await getPrisma().user.findUniqueOrThrow({
      where: { email: "anggota@example.invalid" },
      include: { accounts: true },
    });
    expect(baru).toMatchObject({ role: "MEMBER", mustChangePassword: true });
    expect(baru.accounts).toHaveLength(1);
    expect(baru.accounts[0].password).not.toContain("kata-sandi-sintetis-123");
  });

  it("role injection through the profile form is rejected", async () => {
    sebagai("A");
    const hasil = await accountCommand(
      {},
      form({ operation: "profile", name: "Nama Baru", role: "ADMIN" }),
    );
    expect(hasil.message).toBe("Check the fields.");
    const a = await getPrisma().user.findUniqueOrThrow({
      where: { id: data.A.id },
    });
    expect(a.role).toBe("MEMBER");
    expect(a.name).not.toBe("Nama Baru");
  });
});
