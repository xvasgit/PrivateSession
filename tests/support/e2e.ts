import { expect, type Page } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { muatEnvUji } from "./env-uji";

export const TANPA_DATABASE = process.env.PLAYWRIGHT_DATABASE !== "1";
export const ALASAN_LEWATI = "Requires the test database (npm run e2e).";

/** Direct client for assertions on stored rows; refuses non-*_test databases. */
export const bukaDbUji = () =>
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: muatEnvUji(),
      connectionTimeoutMillis: 5000,
    }),
    log: [],
    errorFormat: "minimal",
  });

/**
 * Submits the sign-in form. The app allows 10 sign-ins per 10 s and all local
 * workers share that bucket, so a 429 is waited out for as long as the server
 * asks instead of weakening the limit for tests.
 */
export async function kirimFormMasuk(
  page: Page,
  akun: { email: string; password: string },
) {
  await page.goto("/sign-in/");
  await page.getByLabel("Email", { exact: true }).fill(akun.email);
  await page.getByLabel("Password", { exact: true }).fill(akun.password);
  for (let percobaan = 1; percobaan <= 6; percobaan++) {
    const response = page.waitForResponse((r) =>
      r.url().includes("/api/auth/sign-in/email"),
    );
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const received = await response;
    if (received.status() !== 429) {
      expect(received.status()).toBe(200);
      return;
    }
    const detik = Number(received.headers()["x-retry-after"] ?? 10);
    await new Promise((resolve) => setTimeout(resolve, (detik + 1) * 1000));
  }
  throw new Error("Sign-in stayed rate limited.");
}
