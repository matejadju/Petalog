import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("E1 – registracija, prijava in ohranitev seje lastnika", async ({ page }) => {
  const id = randomUUID();
  const firstName = `Ana ${id.slice(0, 8)}`;
  const email = `owner-${id}@example.test`;
  const password = randomUUID();
  const form = page.locator("form");
  const greeting = page.getByRole("heading", { name: `Dober dan, ${firstName}`, exact: true });

  await page.goto("/register");
  await form.getByLabel("Ime", { exact: true }).fill(firstName);
  await form.getByLabel("Priimek", { exact: true }).fill("Petalog");
  await form.getByLabel("E-pošta").fill(email);
  await form.getByLabel("Geslo").fill(password);
  await form.getByRole("button", { name: "Ustvari račun" }).click();

  await expect(greeting).toBeVisible();
  await page.getByRole("button", { name: "Odjava" }).click();
  await expect(page).toHaveURL("/login");
  await form.getByLabel("E-pošta").fill(email);
  await form.getByLabel("Geslo").fill(password);
  await form.getByRole("button", { name: "Prijava" }).click();

  await expect(page).toHaveURL("/owner");
  await expect(page.getByRole("heading", { name: "Nadzorna plošča" })).toBeVisible();
  await expect(greeting).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL("/owner");
  await expect(greeting).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dodajte svojo prvo žival" })).toBeVisible();
});
