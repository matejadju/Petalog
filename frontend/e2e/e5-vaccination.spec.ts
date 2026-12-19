import { expect, test } from "@playwright/test";
import { openPatient } from "./helpers";

test("E5 – dodajanje cepljenja in pregled naslednjega roka", async ({ page }) => {
  const { main, patient } = await openPatient(page, "Pika");

  // The timeline filter has the same name as the calendar button and uses aria-pressed.
  const calendar = main
    .getByRole("button", { name: "Cepljenja", exact: true })
    .and(page.locator("button:not([aria-pressed])"));
  await calendar.click();
  await expect(main.getByText("Ni zabeleženih cepljenj.", { exact: true })).toBeVisible();
  await main.getByRole("button", { name: "Dodaj cepljenje" }).click();

  const vaccine = "Testno cepivo";
  const vaccinationDate = "15. 3. 2025";
  const nextDueDate = "15. 3. 2026";
  const dialog = page.getByRole("dialog", { name: "Dodaj cepljenje" });
  await dialog.getByLabel("Cepivo").selectOption({ label: vaccine });
  await expect(dialog.getByRole("alert")).toContainText("interval: 12 mesecev");
  await dialog.getByLabel("Datum", { exact: true }).fill("2025-03-15");
  await dialog.getByRole("button", { name: "Dodaj cepljenje" }).click();

  await expect(main.getByRole("alert").filter({ hasText: "Cepljenje je shranjeno" })).toHaveText(
    `Cepljenje je shranjeno: ${vaccine}, ${vaccinationDate}, naslednji rok ${nextDueDate}.`,
  );

  async function expectCalendarEntry() {
    await expect(main.getByRole("heading", { name: "Cepljenja" })).toBeVisible();
    // Both desktop and mobile calendars are rendered, but only one is visible.
    for (const text of [vaccine, vaccinationDate, nextDueDate]) {
      await expect(main.getByText(text, { exact: true }).filter({ visible: true })).toBeVisible();
    }
  }

  await expectCalendarEntry();
  await page.reload();
  await expect(patient).toBeVisible();
  await expect(main.getByText(`Cepljenje – ${vaccine}`, { exact: true })).toBeVisible();
  await expect(main.getByText(`Naslednji rok: ${nextDueDate}`)).toBeVisible();
  await calendar.click();
  await expectCalendarEntry();
});
