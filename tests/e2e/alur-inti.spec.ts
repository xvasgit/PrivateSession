import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { seedAgendaTemplates } from "../../prisma/data-awal";
import { berkasSesi, MEETING_UJI, TANPA_SESI } from "../support/data-e2e";
import { ALASAN_LEWATI, TANPA_DATABASE } from "../support/e2e";

test.skip(TANPA_DATABASE, ALASAN_LEWATI);

test.describe("sebagai pengguna1", () => {
  test.use({ storageState: berkasSesi("pengguna1") });

  test("membuat meeting lewat formulir dan melihatnya di daftar sendiri", async ({
    page,
  }) => {
    const title = `Rapat E2E ${randomUUID().slice(0, 8)}`;
    await page.goto("/meetings/new/");
    await page.getByLabel("Session code", { exact: true }).fill(randomUUID());
    await page.getByLabel("Meeting title", { exact: true }).fill(title);
    await page.getByRole("button", { name: "Create meeting" }).click();
    await expect(page).toHaveURL(/\/meetings\/\d+\/$/);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();

    await page.goto("/meetings/");
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await expect(
      page.getByRole("link", { name: MEETING_UJI.pengguna1.title }),
    ).toBeVisible();
    // Owner scope in the list query: the other member's meeting is absent.
    await expect(page.getByText(MEETING_UJI.pengguna2.title)).toHaveCount(0);
  });
});

test.describe("tanpa login", () => {
  test.use({ storageState: TANPA_SESI });

  test("katalog template agenda dapat dibaca tamu", async ({ page }) => {
    await page.goto("/katalog/");
    for (const { title } of seedAgendaTemplates)
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
  });
});
