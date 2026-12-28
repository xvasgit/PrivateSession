import { beforeEach, describe, expect, it, vi } from "vitest";

// Module 13: the health check and first-account bootstrap on a real database.
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));

import { GET } from "../../app/api/health/route";
import { LEGACY_USER_ID } from "../../lib/auth/accounts";
import { bootstrapAccounts } from "../../lib/auth/bootstrap";
import { getPrisma } from "../../lib/prisma";
import { resetDatabase } from "./helpers";

const env = {
  BOOTSTRAP_ADMIN_EMAIL: "admin@uji.local",
  BOOTSTRAP_ADMIN_PASSWORD: "sandi-sintetis-admin",
  LEGACY_MEMBER_PASSWORD: "sandi-sintetis-lama",
};
const akun = () =>
  getPrisma().user.findMany({
    orderBy: { email: "asc" },
    include: { accounts: true },
  });

beforeEach(async () => {
  await resetDatabase();
  // The accounts migration creates this credential-free, disabled member.
  await getPrisma().user.upsert({
    where: { id: LEGACY_USER_ID },
    update: { status: "DISABLED" },
    create: {
      id: LEGACY_USER_ID,
      name: "Legacy lab member",
      email: "legacy-lab@example.invalid",
      status: "DISABLED",
    },
  });
});

describe("rilis", () => {
  it("health check menjawab 200 dari basis data sungguhan", async () => {
    expect((await GET()).status).toBe(200);
  });

  it("bootstrap membuat satu ADMIN yang wajib mengganti kata sandi", async () => {
    await bootstrapAccounts(getPrisma(), env);
    const [admin, lama] = await akun();
    expect(admin).toMatchObject({ role: "ADMIN", mustChangePassword: true });
    expect(admin.accounts[0].password).not.toContain("sandi-sintetis");
    expect(lama).toMatchObject({ status: "ACTIVE", mustChangePassword: true });
  });

  it("bootstrap berulang tidak mengubah kredensial yang ada", async () => {
    await bootstrapAccounts(getPrisma(), env);
    const sebelum = await akun();
    await bootstrapAccounts(getPrisma(), {
      ...env,
      BOOTSTRAP_ADMIN_PASSWORD: "sandi-lain-yang-panjang",
    });
    expect(await akun()).toEqual(sebelum);
  });

  it("bootstrap menolak ADMIN kedua dan kata sandi pendek", async () => {
    await bootstrapAccounts(getPrisma(), env);
    await expect(
      bootstrapAccounts(getPrisma(), {
        ...env,
        BOOTSTRAP_ADMIN_EMAIL: "lain@uji.local",
      }),
    ).rejects.toThrow("identity conflict");
    await expect(
      bootstrapAccounts(getPrisma(), { ...env, LEGACY_MEMBER_PASSWORD: "x" }),
    ).rejects.toThrow();
    expect(await akun()).toHaveLength(2);
  });
});
