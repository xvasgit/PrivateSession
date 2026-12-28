import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("../lib/prisma", () => ({
  getPrisma: () => ({ $queryRaw: mocks.query }),
}));

import { GET } from "../app/api/health/route";

let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => error.mockRestore());

describe("GET /api/health/", () => {
  it("answers 200 only after the database answered", async () => {
    mocks.query.mockResolvedValueOnce([{ "?column?": 1 }]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ status: "ok" });
    expect(mocks.query).toHaveBeenCalledOnce();
  });

  it("answers 503 without internal details when the database fails", async () => {
    mocks.query.mockRejectedValueOnce(
      new Error("Can't reach database server at db.rahasia.invalid:5432"),
    );
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "gagal", komponen: "database" });
    expect(JSON.stringify(error.mock.calls)).not.toContain("rahasia");
  });
});
