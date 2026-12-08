import { describe, expect, it, vi } from "vitest";

// connection() needs a Next.js request scope; the weather module is replaced entirely.
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("../../lib/eksternal/cuaca", () => ({ ambilCuaca: vi.fn() }));
import { ambilCuaca } from "../../lib/eksternal/cuaca";
import { GET } from "../../app/api/v1/cuaca/route";

describe("GET /api/v1/cuaca", () => {
  it("returns 200 with no-store when data is available", async () => {
    vi.mocked(ambilCuaca).mockResolvedValue({
      suhuC: 30,
      waktu: "2026-10-16T15:30",
    });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ suhuC: 30, waktu: "2026-10-16T15:30" });
  });

  it("returns 503 Problem Details when the service fails", async () => {
    vi.mocked(ambilCuaca).mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    expect(await res.json()).toMatchObject({
      status: 503,
      title: "Service Unavailable",
    });
  });
});
