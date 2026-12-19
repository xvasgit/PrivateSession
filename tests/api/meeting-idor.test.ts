// Practicum module 11 (A01/A09): IDOR regression for PATCH /api/v1/meetings/[id]/.
// Session and Prisma are mocked, so no database is needed. The database-backed
// variant of the same scenario lives in tests/api-db/akses-tidak-sah.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  identity: vi.fn(),
  update: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../lib/auth/session.server", () => ({
  readIdentity: mocks.identity,
}));
vi.mock("../../lib/auth/authorization", async () => ({
  ...(await vi.importActual<typeof import("../../lib/auth/authorization")>(
    "../../lib/auth/authorization",
  )),
  verifyActor: vi.fn(),
}));
vi.mock("../../lib/prisma", () => {
  const tx = { meetingSession: { update: mocks.update } };
  return {
    getPrisma: () => ({
      $transaction: (run: (t: typeof tx) => unknown) => run(tx),
    }),
  };
});
vi.mock("../../lib/crypto/transcript-encryption.server", () => ({}));
vi.mock("../../lib/crypto/review-signing.server", () => ({}));

import { PATCH } from "../../app/api/v1/meetings/[id]/route";

const signedInAs = (id: string, role: "MEMBER" | "ADMIN" = "MEMBER") =>
  mocks.identity.mockResolvedValue({
    user: { id, role, mustChangePassword: false },
    actor: { userId: id, sessionId: `s-${id}` },
  });

const rename = (id: string, body: unknown = { title: "Renamed by Budi" }) =>
  PATCH(
    new Request(`http://localhost/api/v1/meetings/${id}/`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

const UPDATED = {
  id: 1,
  sessionCode: "ANI-01",
  title: "Renamed by Ani",
  createdAt: new Date("2026-12-17T00:00:00Z"),
  _count: { segments: 0 },
};

describe("PATCH /api/v1/meetings/[id]/ (IDOR, module 11)", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.clearAllMocks();
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it("returns 401 without a session and never touches the database", async () => {
    mocks.identity.mockResolvedValue(null);
    expect((await rename("1")).status).toBe(401);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("Budi cannot rename Ani's meeting: 404, query scoped to Budi, event logged", async () => {
    signedInAs("u-budi");
    // Prisma throws P2025 when the owner-scoped where clause matches no row.
    mocks.update.mockRejectedValue({ code: "P2025" });

    const res = await rename("1");

    expect(res.status).toBe(404);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1, ownerId: "u-budi" } }),
    );
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({
      jenis: "akses_ditolak",
      userId: "u-budi",
      meetingId: 1,
      status: 404,
      rute: "PATCH /api/v1/meetings/[id]/",
    });
    expect(line).not.toMatch(/cookie|token|password/i);
  });

  it("ADMIN is scoped to its own meetings too (no bypass)", async () => {
    signedInAs("u-admin", "ADMIN");
    mocks.update.mockRejectedValue({ code: "P2025" });
    expect((await rename("1")).status).toBe(404);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1, ownerId: "u-admin" } }),
    );
  });

  it("the owner Ani can still rename her meeting (control does not break legitimate access)", async () => {
    signedInAs("u-ani");
    mocks.update.mockResolvedValue(UPDATED);
    const res = await rename("1", { title: "Renamed by Ani" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 1, title: "Renamed by Ani" });
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1, ownerId: "u-ani" } }),
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("rejects an ownerId smuggled into the body with 422 (mass assignment)", async () => {
    signedInAs("u-budi");
    const res = await rename("1", { title: "x".repeat(5), ownerId: "u-budi" });
    expect(res.status).toBe(422);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
