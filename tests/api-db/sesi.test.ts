import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Module 12: the real sign-in endpoint, Better Auth configuration and DAL.
// Every other integration test replaces ambilSesi(); this one proves it.
const permintaan = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => permintaan.headers }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

import { GET, POST } from "../../app/api/auth/[...all]/route";
import { ambilSesi, sesiWajib } from "../../lib/dal";
import { getPrisma } from "../../lib/prisma";
import { fixtureUser } from "../support/auth-fixtures";
import { resetDatabase } from "./helpers";

const ASAL = new URL(process.env.BETTER_AUTH_URL!).origin;
const kirim = (
  path: string,
  body: object,
  headers: Record<string, string> = {},
) =>
  POST(
    new Request(`${ASAL}/api/auth/${path}/`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ASAL, ...headers },
      body: JSON.stringify(body),
    }),
  );
const masuk = (email: string, password: string) =>
  kirim("sign-in/email", { email, password });
/** Turns Set-Cookie into the Cookie header a browser would send next. */
const cookieDari = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
const pakaiCookie = (cookie: string) => {
  permintaan.headers = new Headers(cookie ? { cookie } : {});
};

let akun: Awaited<ReturnType<typeof fixtureUser>>;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  pakaiCookie("");
  await resetDatabase();
  await getPrisma().rateLimit.deleteMany();
  akun = await fixtureUser(getPrisma());
});
afterEach(() => warn.mockRestore());

describe("masuk dan membaca sesi", () => {
  it("login sah memberi cookie HttpOnly dan identitas dari basis data", async () => {
    const res = await masuk(akun.email, akun.password);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true }); // no token in the body
    expect(res.headers.getSetCookie()[0]).toMatch(/HttpOnly/i);

    pakaiCookie(cookieDari(res));
    expect(await ambilSesi()).toEqual({
      id: akun.id,
      peran: "MEMBER",
      sesiId: expect.any(String),
      wajibGantiSandi: false,
    });
  });

  it("sandi salah dan email tidak terdaftar dijawab 401 yang sama", async () => {
    const salah = await masuk(akun.email, "sandi-sintetis-salah");
    const asing = await masuk("tidak-ada@example.invalid", akun.password);
    expect(salah.status).toBe(401);
    expect(asing.status).toBe(401);
    expect(await salah.json()).toEqual(await asing.json());
    expect(await getPrisma().session.count()).toBe(0);
    expect(warn).toHaveBeenCalledTimes(2);
    const log = warn.mock.calls.flat().join("\n");
    expect(log).toContain('"jenis":"login_gagal"');
    expect(log).not.toContain(akun.email);
    expect(log).not.toContain("sandi-sintetis-salah");
  });

  it("akun DISABLED tidak dapat masuk walaupun sandinya benar", async () => {
    await getPrisma().user.update({
      where: { id: akun.id },
      data: { status: "DISABLED" },
    });
    const nonaktif = await masuk(akun.email, akun.password);
    expect(nonaktif.status).toBe(401);
    expect(await getPrisma().session.count()).toBe(0);
    // Jawaban yang berbeda akan membenarkan bahwa sandinya tepat.
    const salah = await masuk(akun.email, "sandi-sintetis-salah");
    expect(await nonaktif.json()).toEqual(await salah.json());
  });

  it("percobaan ke-11 dalam 10 detik dibatasi 429", async () => {
    const status: number[] = [];
    for (let i = 0; i < 11; i++)
      status.push((await masuk(akun.email, "sandi-sintetis-salah")).status);
    expect(status).toEqual([...Array(10).fill(401), 429]);
  });

  it.each([
    ["Origin asing", "sign-in/email", { origin: "https://asing.example" }, 403],
    ["pendaftaran publik", "sign-up/email", {}, 404],
  ])("%s ditolak", async (_, path, headers, status) => {
    const body = { email: akun.email, password: akun.password };
    expect((await kirim(path, body, headers)).status).toBe(status);
    expect(await getPrisma().session.count()).toBe(0);
  });
});

describe("sesi yang tidak sah dibaca sebagai tamu", () => {
  let cookie = "";
  beforeEach(async () => {
    cookie = cookieDari(await masuk(akun.email, akun.password));
    pakaiCookie(cookie);
    expect(await ambilSesi()).not.toBeNull(); // positive control
  });

  it("tanpa cookie dan cookie palsu", async () => {
    pakaiCookie("");
    expect(await ambilSesi()).toBeNull();
    pakaiCookie("private-session.session_token=forged");
    expect(await ambilSesi()).toBeNull();
  });
  it("sesi kedaluwarsa", async () => {
    await getPrisma().session.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await ambilSesi()).toBeNull();
  });
  it("akun dinonaktifkan setelah masuk", async () => {
    await getPrisma().user.update({
      where: { id: akun.id },
      data: { status: "DISABLED" },
    });
    expect(await ambilSesi()).toBeNull();
    const res = await GET(
      new Request(`${ASAL}/api/auth/get-session/`, { headers: { cookie } }),
    );
    expect(await res.json()).toBeNull();
  });
  it("cookie lama setelah keluar", async () => {
    expect((await kirim("sign-out", {}, { cookie })).status).toBe(200);
    expect(await ambilSesi()).toBeNull();
  });
});

describe("sesiWajib dan kata sandi awal", () => {
  it("tamu dialihkan ke /sign-in/", async () => {
    await expect(sesiWajib()).rejects.toThrow("REDIRECT:/sign-in/");
  });

  it("sandi awal wajib diganti; setelah itu semua sesi lama dicabut", async () => {
    const baru = await fixtureUser(getPrisma(), "MEMBER", true);
    const cookie = cookieDari(await masuk(baru.email, baru.password));
    pakaiCookie(cookie);
    await expect(sesiWajib()).rejects.toThrow(
      "REDIRECT:/account/change-password/",
    );

    const newPassword = "sandi-sintetis-pengganti";
    const res = await kirim(
      "change-password",
      {
        currentPassword: baru.password,
        newPassword,
        confirmation: newPassword,
      },
      { cookie },
    );
    expect(res.status).toBe(200);
    expect(await ambilSesi()).toBeNull();
    pakaiCookie(cookieDari(await masuk(baru.email, newPassword)));
    expect(await sesiWajib()).toMatchObject({
      id: baru.id,
      wajibGantiSandi: false,
    });
  });
});
