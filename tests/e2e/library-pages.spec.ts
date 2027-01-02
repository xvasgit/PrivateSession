import { expect, test } from "@playwright/test";
import type { PrismaClient } from "../../generated/prisma/client";
import { fixtureUser, removeFixtureUser } from "../support/auth-fixtures";
import {
  ALASAN_LEWATI,
  bukaDbUji,
  kirimFormMasuk,
  TANPA_DATABASE,
} from "../support/e2e";

test.skip(TANPA_DATABASE, ALASAN_LEWATI);
let db: PrismaClient;
let account: Awaited<ReturnType<typeof fixtureUser>>;

test.beforeAll(async () => {
  if (TANPA_DATABASE) return;
  db = bukaDbUji();
  account = await fixtureUser(db);
  await db.meetingSession.createMany({
    data: Array.from({ length: 23 }, (_, i) => ({
      ownerId: account.id,
      sessionCode: `PAGE-${i + 1}`,
      title: `Synthetic meeting ${i + 1}`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    })),
  });
});
test.afterAll(async () => {
  if (!db) return;
  if (account) await removeFixtureUser(db, account.id);
  await db.$disconnect();
});

test("the library shows 20 meetings per page, newest first", async ({
  page,
}) => {
  await kirimFormMasuk(page, account);
  await expect(page).toHaveURL(/\/meetings\/$/);
  const meetings = page.getByRole("main").getByRole("listitem");
  await expect(meetings).toHaveCount(20);
  await expect(meetings.first()).toContainText("Synthetic meeting 23");
  await expect(page.getByText("Showing 1–20 of 23 meetings")).toBeVisible();

  await page.getByRole("link", { name: "Older meetings" }).click();
  await expect(page).toHaveURL(/\/meetings\/\?page=2$/);
  await expect(meetings).toHaveCount(3);
  await expect(meetings.last()).toContainText("Synthetic meeting 1");
  await expect(page.getByText("Showing 21–23 of 23 meetings")).toBeVisible();
  await expect(page.getByRole("link", { name: "Older meetings" })).toHaveCount(
    0,
  );

  await page.goto("/meetings/?page=99");
  await expect(
    page.getByText("There are no meetings on this page."),
  ).toBeVisible();
  await page.goto("/meetings/?page=abc");
  await expect(meetings).toHaveCount(20);
});
