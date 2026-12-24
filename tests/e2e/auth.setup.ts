import { expect, test as setup } from "@playwright/test";
import { AKUN_UJI, berkasSesi, type NamaAkun } from "../support/data-e2e";
import { kirimFormMasuk } from "../support/e2e";
import { muatEnvUji } from "../support/env-uji";

// Signs in once per seeded account and keeps the session cookie for the specs.
for (const nama of Object.keys(AKUN_UJI) as NamaAkun[]) {
  setup(`masuk sebagai ${nama}`, async ({ page }) => {
    muatEnvUji();
    await kirimFormMasuk(page, {
      email: AKUN_UJI[nama].email,
      password: process.env.SANDI_UJI!,
    });
    await expect(page).toHaveURL(/\/meetings\/$/);
    await page.context().storageState({ path: berkasSesi(nama) });
  });
}
