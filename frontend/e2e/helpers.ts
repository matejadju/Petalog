import { expect, type Page } from "@playwright/test";

export async function loginAs(page: Page, account: "empty" | "owner" | "vet") {
  const password = process.env.PETALOG_E2E_PASSWORD;
  if (!password) throw new Error("Missing isolated E2E account password");

  await page.goto("/login");
  const login = page.locator("form");
  await login.getByLabel("E-pošta").fill(`${account}@example.test`);
  await login.getByLabel("Geslo").fill(password);
  await login.getByRole("button", { name: "Prijava" }).click();
  await expect(page).toHaveURL(account === "vet" ? "/veterinarian" : "/owner");
}

export async function openPatient(page: Page, name: "Reks" | "Pika") {
  await loginAs(page, "vet");
  const main = page.getByRole("main");
  await main.getByRole("searchbox", { name: "Iskanje pacienta" }).fill(name);
  await main.getByRole("link", { name: `${name} · Pes` }).click();
  await expect(page).toHaveURL(/\/animals\/\d+$/);
  const patient = main.getByText(name, { exact: true });
  await expect(patient).toBeVisible();
  return { main, patient };
}
