import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
// Only the session read is replaced. The matrix, queries and verifyActor() are real.
vi.mock("../../lib/dal", () => ({ ambilSesi: vi.fn() }));

import { GET as daftarPengguna } from "../../app/api/v1/pengguna/route";
import { GET as segmen } from "../../app/api/v1/meetings/[id]/segments/route";
import {
  DELETE,
  GET as satuMeeting,
  PATCH,
} from "../../app/api/v1/meetings/[id]/route";
import {
  GET as daftarMeeting,
  POST as buatMeeting,
} from "../../app/api/v1/meetings/route";
import { POST as buatTemplate } from "../../app/api/v1/templates/route";
import { meetingCipher } from "../../lib/crypto/transcript-encryption.server";
import { ambilSesi } from "../../lib/dal";
import type { Pengguna } from "../../lib/otorisasi";
import { getPrisma } from "../../lib/prisma";
import { buatDataUji } from "./data-uji";
import { ctx, get, jsonRequest } from "./helpers";

type Siapa = "tamu" | "A" | "B" | "ADMIN" | "SANDI_AWAL";
let data: Awaited<ReturnType<typeof buatDataUji>>;
let id = "";

const sebagai = (siapa: Siapa) => {
  const p: Pengguna | null = siapa === "tamu" ? null : data[siapa];
  vi.mocked(ambilSesi).mockResolvedValue(p);
};
const meeting = () =>
  getPrisma().meetingSession.findUnique({ where: { id: Number(id) } });

beforeEach(async () => {
  data = await buatDataUji();
  id = String(data.meetingId);
});

describe("DELETE /api/v1/meetings/{id}", () => {
  it.each<[string, Siapa, number, boolean]>([
    ["tanpa sesi", "tamu", 401, true],
    ["sandi awal belum diganti", "SANDI_AWAL", 403, true],
    ["pengguna lain (IDOR)", "B", 404, true],
    ["ADMIN bukan pemilik", "ADMIN", 404, true],
    ["pemilik", "A", 204, false],
  ])("%s (%s) menghasilkan %i", async (_nama, siapa, status, masihAda) => {
    sebagai(siapa);
    const res = await DELETE(new Request(`http://localhost/x/${id}/`), ctx(id));
    expect(res.status).toBe(status);
    expect(Boolean(await meeting())).toBe(masihAda);
  });
});

describe("PATCH /api/v1/meetings/{id}", () => {
  it.each<[string, Siapa, number, string]>([
    ["tanpa sesi", "tamu", 401, "Rapat sintetis A"],
    ["pengguna lain (IDOR)", "B", 404, "Rapat sintetis A"],
    ["ADMIN bukan pemilik", "ADMIN", 404, "Rapat sintetis A"],
    ["pemilik", "A", 200, "Judul diubah"],
  ])("%s (%s) menghasilkan %i", async (_nama, siapa, status, judul) => {
    sebagai(siapa);
    const res = await PATCH(
      jsonRequest(
        `/api/v1/meetings/${id}/`,
        "PATCH",
        '{"title":"Judul diubah"}',
      ),
      ctx(id),
    );
    expect(res.status).toBe(status);
    expect((await meeting())?.title).toBe(judul);
  });
});

describe("GET /api/v1/meetings/{id} and /segments/", () => {
  it.each<[string, Siapa, number]>([
    ["tanpa sesi", "tamu", 401],
    ["pengguna lain (IDOR)", "B", 404],
    ["ADMIN bukan pemilik", "ADMIN", 404],
    ["pemilik", "A", 200],
  ])("meeting: %s (%s) menghasilkan %i", async (_nama, siapa, status) => {
    sebagai(siapa);
    expect((await satuMeeting(get(`/x/${id}/`), ctx(id))).status).toBe(status);
  });

  it.each<[string, Siapa, number]>([
    ["tanpa sesi", "tamu", 401],
    ["pengguna lain (IDOR)", "B", 404],
    ["pemilik", "A", 200],
  ])("segmen: %s (%s) menghasilkan %i", async (_nama, siapa, status) => {
    const meeting = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id: Number(id) },
    });
    const encrypted = await (
      await meetingCipher(meeting)
    ).sealTranscript("Transkrip sintetis.", {
      sessionId: Number(id),
      sequence: 1,
    });
    await getPrisma().transcriptSegment.create({
      data: { sessionId: Number(id), sequence: 1, ...encrypted },
    });
    sebagai(siapa);
    const res = await segmen(get(`/x/${id}/segments/`), ctx(id));
    expect(res.status).toBe(status);
    const body = await res.json();
    expect(JSON.stringify(body).includes("Transkrip sintetis.")).toBe(
      status === 200,
    );
  });

  it("404 for someone else's meeting is indistinguishable from a missing id", async () => {
    sebagai("B");
    const milikOrangLain = await satuMeeting(get(`/x/${id}/`), ctx(id));
    await getPrisma().meetingSession.delete({ where: { id: Number(id) } });
    const tidakAda = await satuMeeting(get(`/x/${id}/`), ctx(id));
    expect(milikOrangLain.status).toBe(404);
    expect(await milikOrangLain.json()).toEqual(await tidakAda.json());
  });
});

describe("GET and POST /api/v1/meetings/", () => {
  it("lists only the caller's meetings", async () => {
    sebagai("B");
    expect((await (await daftarMeeting(get("/x/"))).json()).data).toEqual([]);
    sebagai("A");
    expect((await (await daftarMeeting(get("/x/"))).json()).data).toHaveLength(
      1,
    );
  });

  it("rejects an ownerId injected into the body (mass assignment)", async () => {
    sebagai("B");
    const kirim = (extra: object) =>
      buatMeeting(
        jsonRequest(
          "/api/v1/meetings/",
          "POST",
          JSON.stringify({
            sessionCode: "UJI-B",
            title: "Rapat sintetis B",
            ...extra,
          }),
        ),
      );
    expect((await kirim({ ownerId: data.A.id })).status).toBe(422);
    expect(await getPrisma().meetingSession.count()).toBe(1);
    // Without the injected key, the owner comes from the session.
    const res = await kirim({});
    expect(res.status).toBe(201);
    const row = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id: (await res.json()).id },
    });
    expect(row.ownerId).toBe(data.B.id);
  });
});

describe("GET /api/v1/pengguna/ (ADMIN only)", () => {
  it.each<[Siapa, number]>([
    ["tamu", 401],
    ["A", 403],
    ["SANDI_AWAL", 403],
    ["ADMIN", 200],
  ])("sesi %s menghasilkan %i", async (siapa, status) => {
    sebagai(siapa);
    expect((await daftarPengguna()).status).toBe(status);
  });

  it("returns a minimal DTO without password hashes or session tokens", async () => {
    sebagai("ADMIN");
    const body = await (await daftarPengguna()).json();
    expect(body.data).toHaveLength(4);
    for (const user of body.data)
      expect(Object.keys(user).sort()).toEqual(
        ["createdAt", "email", "id", "name", "role", "status"].sort(),
      );
  });
});

describe("POST /api/v1/templates/ (ADMIN only)", () => {
  it.each<[Siapa, number, number]>([
    ["tamu", 401, 0],
    ["A", 403, 0],
    ["ADMIN", 201, 1],
  ])("sesi %s menghasilkan %i", async (siapa, status, jumlah) => {
    sebagai(siapa);
    const res = await buatTemplate(
      jsonRequest(
        "/api/v1/templates/",
        "POST",
        JSON.stringify({
          title: "Retro sintetis",
          category: "retrospective",
          description: "Templat uji sintetis.",
          agendaItems: ["Yang berjalan baik", "Perbaikan"],
          durationMinutes: 30,
        }),
      ),
    );
    expect(res.status).toBe(status);
    expect(await getPrisma().agendaTemplate.count()).toBe(jumlah);
  });
});
