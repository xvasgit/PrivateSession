import { afterEach, describe, expect, it, vi } from "vitest";

// Module 13 regression: a build without secrets (Docker, CI) turned /meetings,
// /account and /admin/accounts into static redirects to /sign-in/, so signed-in
// users could never open them. During a prerender headers() must be reached
// first; it is what tells Next.js that the page depends on the request.
const mocks = vi.hoisted(() => ({ headers: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: mocks.headers }));

import { readIdentity } from "../lib/auth/session.server";

afterEach(() => vi.unstubAllEnvs());

describe("readIdentity without configuration", () => {
  it("lets the prerender signal through instead of answering 'signed out'", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    vi.stubEnv("DATABASE_URL", "");
    mocks.headers.mockRejectedValueOnce(new Error("PRERENDER_SIGNAL"));
    await expect(readIdentity()).rejects.toThrow("PRERENDER_SIGNAL");
  });

  it("still fails closed for a real request", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    mocks.headers.mockResolvedValueOnce(new Headers());
    await expect(readIdentity()).resolves.toBeNull();
  });
});
