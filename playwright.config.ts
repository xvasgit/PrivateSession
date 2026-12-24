import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { muatEnvUji } from "./tests/support/env-uji";

// 3100 differs from `next dev` (3000), so tests never reuse a development server.
const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("Invalid Playwright port");
const dev = process.env.PLAYWRIGHT_DEV === "1";
const baseURL = `http://localhost:${port}`;

// `npm run e2e` sets PLAYWRIGHT_DATABASE=1. Without it (CI until module 13) the
// database-backed specs are skipped and only public pages are tested.
const withDatabase = process.env.PLAYWRIGHT_DATABASE === "1";
const key = () => randomBytes(32).toString("base64");
// Next.js never overrides variables that are already set, so these win over
// .env.local: *_test database and throwaway keys instead of the lab's.
// Not replaced: REVIEW_SIGNING_KEY, because a production build accepts only the
// public keys committed in lib/crypto/review-keys.json.
const testEnv: Record<string, string> = withDatabase
  ? {
      DATABASE_URL: muatEnvUji(),
      BETTER_AUTH_SECRET: key(),
      DATA_ENCRYPTION_KEY: key(),
      DATA_KEKS: `kek-e2e:${key()}`,
      DATA_KEK_ACTIVE: "kek-e2e",
    }
  : {};

const viewport = (width: number, height: number) => ({
  use: { ...devices["Desktop Chrome"], viewport: { width, height } },
  dependencies: withDatabase ? ["setup"] : [],
});
// Pure HTTP status checks do not depend on the viewport: run them once.
const HTTP_ONLY = /akses-tidak-sah\.spec\.ts/;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // Every spec uses its own accounts or read-only fixtures, so workers can share
  // one test database. Four keeps the shared login rate limit manageable.
  workers: withDatabase ? 4 : undefined,
  timeout: withDatabase ? 90_000 : 30_000,
  // Measured 2026-12-23: opening a PostgreSQL connection on the lab laptop takes
  // 0.4-2.3 s during a run (an open one answers in 1 ms), so 5 s is too tight.
  expect: { timeout: withDatabase ? 15_000 : 5_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    // Traces, screenshots and videos would store session cookies and form values.
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    ...(withDatabase ? [{ name: "setup", testMatch: /auth\.setup\.ts/ }] : []),
    { name: "mobile", testIgnore: HTTP_ONLY, ...viewport(390, 844) },
    { name: "tablet", testIgnore: HTTP_ONLY, ...viewport(768, 1024) },
    { name: "desktop", ...viewport(1280, 800) },
  ],
  webServer: {
    command: `node node_modules/next/dist/bin/next ${dev ? "dev" : "start"} --hostname localhost --port ${port}`,
    url: baseURL,
    env: {
      ...testEnv,
      BETTER_AUTH_URL: baseURL,
    },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
