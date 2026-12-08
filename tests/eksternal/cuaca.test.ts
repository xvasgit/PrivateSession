import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { ambilCuaca } from "../../lib/eksternal/cuaca";

// Replaces the global fetch: no test ever reaches the real Open-Meteo service.
const reply = (fn: () => Promise<Response>) => {
  const mock = vi.fn<typeof fetch>(fn);
  vi.stubGlobal("fetch", mock);
  return mock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ambilCuaca with a stubbed fetch", () => {
  it("returns the temperature from a valid response", async () => {
    const fetchMock = reply(async () =>
      Response.json({
        current: { time: "2026-10-16T15:30", temperature_2m: 31.2 },
      }),
    );
    expect(await ambilCuaca()).toEqual({
      suhuC: 31.2,
      waktu: "2026-10-16T15:30",
    });
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("current=temperature_2m");
    expect(url).toContain("latitude=-6.23");
    expect(url).toContain("longitude=106.78");
  });

  it("returns null when the provider answers 503", async () => {
    reply(async () => new Response("busy", { status: 503 }));
    expect(await ambilCuaca()).toBeNull();
  });

  it("returns null when the response format changes", async () => {
    reply(async () => Response.json({ current: { temp: "hot" } }));
    expect(await ambilCuaca()).toBeNull();
  });

  it("returns null when the request times out", async () => {
    reply(async () => {
      throw new DOMException("timed out", "TimeoutError");
    });
    expect(await ambilCuaca()).toBeNull();
  });
});
