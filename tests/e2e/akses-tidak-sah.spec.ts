import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { PrismaClient } from "../../generated/prisma/client";
import {
  AKUN_UJI,
  berkasSesi,
  MEETING_UJI,
  TANPA_SESI,
} from "../support/data-e2e";
import { ALASAN_LEWATI, bukaDbUji, TANPA_DATABASE } from "../support/e2e";

// Module 12: unauthorized access proven over HTTP (exact status, response body
// and unchanged rows), because an attacker calls the endpoint directly.
test.skip(TANPA_DATABASE, ALASAN_LEWATI);

const MILIK_2 = MEETING_UJI.pengguna2;
const URL_MILIK_2 = `/api/v1/meetings/${MILIK_2.id}/`;
const ID_TIDAK_ADA = 2147483647;

let db: PrismaClient;
test.beforeAll(() => {
  db = bukaDbUji();
});
test.afterAll(() => db?.$disconnect());
const barisMilik2 = () =>
  db.meetingSession.findUniqueOrThrow({ where: { id: MILIK_2.id } });

test.describe("tanpa login", () => {
  test.use({ storageState: TANPA_SESI });

  for (const path of ["/meetings/new/", `/meetings/${MILIK_2.id}/`])
    test(`halaman ${path} dialihkan ke /sign-in/`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in\/$/);
      await expect(page.getByText(MILIK_2.title)).toHaveCount(0);
    });

  test("GET /api/v1/meetings/ ditolak 401", async ({ request }) => {
    const res = await request.get("/api/v1/meetings/");
    expect(res.status()).toBe(401);
    expect(await res.text()).not.toContain(MILIK_2.title);
  });

  test("POST /api/v1/meetings/ ditolak 401 dan tidak menyimpan apa pun", async ({
    request,
  }) => {
    const sessionCode = randomUUID();
    const res = await request.post("/api/v1/meetings/", {
      data: { sessionCode, title: "Tanpa sesi" },
    });
    expect(res.status()).toBe(401);
    expect(await db.meetingSession.count({ where: { sessionCode } })).toBe(0);
  });

  test("PATCH dengan cookie sesi palsu ditolak 401", async ({ request }) => {
    const sebelum = await barisMilik2();
    const res = await request.patch(URL_MILIK_2, {
      headers: { cookie: "__Secure-private-session.session_token=forged" },
      data: { title: "Diambil alih" },
    });
    expect(res.status()).toBe(401);
    expect(await barisMilik2()).toEqual(sebelum);
  });
});

test.describe("sebagai pengguna1 (MEMBER)", () => {
  test.use({ storageState: berkasSesi("pengguna1") });

  test("peran salah: GET /api/v1/pengguna/ ditolak 403 tanpa daftar email", async ({
    page,
  }) => {
    const res = await page.request.get("/api/v1/pengguna/");
    expect(res.status()).toBe(403);
    expect(await res.text()).not.toContain("@uji.local");
  });

  test("peran salah: POST /api/v1/templates/ ditolak 403 dan tidak menyimpan apa pun", async ({
    page,
  }) => {
    const title = `Template ${randomUUID()}`;
    const res = await page.request.post("/api/v1/templates/", {
      data: {
        title,
        category: "standup",
        description: "Data sintetis dari uji E2E.",
        agendaItems: ["Satu"],
        durationMinutes: 15,
      },
    });
    expect(res.status()).toBe(403);
    expect(await db.agendaTemplate.count({ where: { title } })).toBe(0);
  });

  // Streamed pages keep HTTP 200 and render the not-found UI (Next.js docs,
  // not-found.md), so the proof here is the raw response body, not the status.
  for (const [kasus, path] of [
    ["peran salah", "/admin/accounts/"],
    ["objek pengguna2", `/meetings/${MILIK_2.id}/`],
  ])
    test(`${kasus}: halaman ${path} menampilkan "not found" tanpa data`, async ({
      page,
    }) => {
      const mentah = await (await page.request.get(path)).text();
      expect(mentah).not.toContain("@uji.local");
      expect(mentah).not.toContain(MILIK_2.title);
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: /not found/i }),
      ).toBeVisible();
    });

  test("objek pengguna2: GET meeting dan segmen menghasilkan 404 tanpa data", async ({
    page,
  }) => {
    for (const path of [URL_MILIK_2, `${URL_MILIK_2}segments/`]) {
      const res = await page.request.get(path);
      expect(res.status()).toBe(404);
      const body = await res.text();
      expect(body).not.toContain(MILIK_2.title);
      expect(body).not.toContain(MILIK_2.sessionCode);
    }
  });

  test("objek pengguna2: 404 tidak dapat dibedakan dari id yang tidak ada", async ({
    page,
  }) => {
    const [asing, kosong] = await Promise.all(
      [MILIK_2.id, ID_TIDAK_ADA].map(async (id) => {
        const res = await page.request.get(`/api/v1/meetings/${id}/`);
        return {
          status: res.status(),
          body: (await res.text()).replaceAll(String(id), "{id}"),
        };
      }),
    );
    expect(asing.status).toBe(404);
    expect(asing).toEqual(kosong);
  });

  test("objek pengguna2: PATCH dan DELETE menghasilkan 404 dan data tetap", async ({
    page,
  }) => {
    const sebelum = await barisMilik2();
    const ubah = await page.request.patch(URL_MILIK_2, {
      data: { title: "Diambil alih" },
    });
    expect(ubah.status()).toBe(404);
    const hapus = await page.request.delete(URL_MILIK_2);
    expect(hapus.status()).toBe(404);
    expect(await barisMilik2()).toEqual(sebelum);
  });
});

test.describe("kontrol positif", () => {
  test.describe("admin", () => {
    test.use({ storageState: berkasSesi("admin") });

    test("GET /api/v1/pengguna/ menghasilkan 200", async ({ page }) => {
      const res = await page.request.get("/api/v1/pengguna/");
      expect(res.status()).toBe(200);
      expect(await res.text()).toContain(AKUN_UJI.pengguna1.email);
    });

    test("tetap 404 untuk meeting milik pengguna2 (ADMIN tidak melewati kepemilikan)", async ({
      page,
    }) => {
      const res = await page.request.get(URL_MILIK_2);
      expect(res.status()).toBe(404);
      expect(await res.text()).not.toContain(MILIK_2.title);
    });
  });

  test.describe("pengguna2", () => {
    test.use({ storageState: berkasSesi("pengguna2") });

    test("pemilik membaca meeting miliknya: 200", async ({ page }) => {
      const res = await page.request.get(URL_MILIK_2);
      expect(res.status()).toBe(200);
      expect(await res.json()).toMatchObject(MILIK_2);
    });
  });
});
