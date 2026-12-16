import { expect, test } from "@playwright/test";

test("E3 – iskanje živali in pregled alergij", async ({ page }) => {
  const password = process.env.PETALOG_E2E_PASSWORD;
  if (!password) throw new Error("Missing isolated E2E account password");

  await page.goto("/login");
  const login = page.locator("form");
  await login.getByLabel("E-pošta").fill("owner@example.test");
  await login.getByLabel("Geslo").fill(password);
  await login.getByRole("button", { name: "Prijava" }).click();
  await expect(page).toHaveURL("/owner");

  const main = page.getByRole("main");
  const search = main.getByRole("searchbox", { name: "Išči po imenu" });
  const records = main.getByRole("button", { name: "Karton", exact: true });
  const allAnimals = ["Bela", "Luna", "Lunko"];

  async function expectAnimals(names: string[]) {
    await expect(records).toHaveCount(names.length);
    for (const name of names) {
      await expect(main.getByText(name, { exact: true })).toBeVisible();
    }
  }

  await expectAnimals(allAnimals);
  await search.fill("  UN  ");
  await expectAnimals(["Luna", "Lunko"]);
  await expect(main.getByText("Bela", { exact: true })).toHaveCount(0);

  await search.fill("Neobstoječa žival");
  await expect(main.getByRole("status")).toHaveText("Ni živali s tem imenom");
  await expect(records).toHaveCount(0);
  await search.clear();
  await expectAnimals(allAnimals);
  await expect(main.getByRole("status")).toHaveCount(0);

  await search.fill("Luna");
  await expectAnimals(["Luna"]);
  await records.click();
  await expect(page).toHaveURL(/\/animals\/\d+$/);
  await expect(page.getByRole("heading", { name: "Karton živali" })).toBeVisible();
  await expect(main.getByText("Luna", { exact: true })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Alergije" })).toBeVisible();
  await expect(main.getByRole("listitem").getByText("Cvetni prah", { exact: true })).toBeVisible();
  await expect(main.getByRole("button", { name: "Nov zapis" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Dodaj alergijo" })).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL("/owner");
  await search.clear();
  await expectAnimals(allAnimals);
});
