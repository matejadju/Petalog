import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("E2 – dodajanje živali in odpiranje kartona", async ({ page }) => {
  const password = process.env.PETALOG_E2E_PASSWORD;
  if (!password) throw new Error("Missing isolated E2E account password");
  const name = `Bela ${randomUUID()}`;

  await page.goto("/login");
  const login = page.locator("form");
  await login.getByLabel("E-pošta").fill("empty@example.test");
  await login.getByLabel("Geslo").fill(password);
  await login.getByRole("button", { name: "Prijava" }).click();
  await expect(page.getByRole("heading", { name: "Dodajte svojo prvo žival" })).toBeVisible();

  await page.getByRole("button", { name: "Dodaj žival" }).click();
  const dialog = page.getByRole("dialog", { name: "Dodaj žival" });
  await dialog.getByLabel("Ime", { exact: true }).fill(name);
  await dialog.getByLabel("Vrsta").selectOption({ label: "Pes" });
  await dialog.getByLabel("Spol").selectOption({ label: "Samica" });
  await dialog.getByLabel("Pasma (neobvezno)").fill("Beagle");
  await dialog.getByRole("button", { name: "Dodaj žival" }).click();

  const main = page.getByRole("main");
  const animalName = main.getByText(name, { exact: true });
  const openRecord = main.getByRole("button", { name: "Karton", exact: true });
  await expect(animalName).toBeVisible();
  await expect(openRecord).toHaveCount(1);

  await page.reload();
  await expect(page).toHaveURL("/owner");
  await expect(animalName).toBeVisible();
  await expect(main.getByText("Pes · Beagle", { exact: true })).toBeVisible();
  await expect(openRecord).toHaveCount(1);
  await openRecord.click();

  await expect(page).toHaveURL(/\/animals\/\d+$/);
  await expect(page.getByRole("heading", { name: "Karton živali" })).toBeVisible();
  await expect(animalName).toBeVisible();
  await expect(main.getByText("Pes · Beagle · Samica", { exact: true })).toBeVisible();

  const recordUrl = page.url();
  await page.goBack();
  await expect(animalName).toBeVisible();
  await openRecord.click();
  await expect(page).toHaveURL(recordUrl);
});
