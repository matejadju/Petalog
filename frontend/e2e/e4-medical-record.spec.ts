import { expect, test } from "@playwright/test";
import { openPatient } from "./helpers";

test("E4 – ustvarjanje, urejanje in zaključevanje zdravstvenega zapisa", async ({ page }) => {
  const { main } = await openPatient(page, "Reks");
  const animalUrl = page.url();
  await main.getByRole("button", { name: "Nov zapis" }).click();
  await expect(page).toHaveURL(`${animalUrl}/medical-records/new`);

  const history = "Lastnik opaža praskanje za levim ušesom.";
  const initialDiagnosis = "Draženje kože";
  const finalDiagnosis = "Blago draženje kože za levim ušesom";
  const anamnesis = main.getByLabel("Anamneza");
  const diagnosis = main.getByLabel("Diagnoza");
  const save = main.getByRole("button", { name: "Shrani osnutek" });
  const close = main.getByRole("button", { name: "Zaključi zapis" });
  const saved = main.getByText("Osnutek je shranjen.", { exact: true });

  await anamnesis.fill(history);
  await diagnosis.fill(initialDiagnosis);
  await save.click();
  await expect(page).toHaveURL(/\/medical-records\/\d+$/);
  const recordUrl = page.url();
  await expect(saved).toBeVisible();
  await expect(anamnesis).toHaveValue(history);
  await expect(diagnosis).toHaveValue(initialDiagnosis);

  await diagnosis.fill(finalDiagnosis);
  await expect(close).toBeDisabled();
  await save.click();
  await expect(saved).toBeVisible();
  await expect(close).toBeEnabled();
  await page.reload();
  await expect(diagnosis).toHaveValue(finalDiagnosis);

  await close.click();
  const confirmation = page.getByRole("dialog", { name: "Zaključi zapis" });
  await confirmation.getByRole("button", { name: "Zaključi zapis" }).click();

  async function expectLockedRecord() {
    await expect(main.getByText(/Zapis je zaklenjen/)).toBeVisible();
    await expect(main.getByText(history, { exact: true })).toBeVisible();
    await expect(main.getByText(finalDiagnosis, { exact: true })).toBeVisible();
    await expect(anamnesis).toHaveCount(0);
    await expect(diagnosis).toHaveCount(0);
    await expect(main.getByLabel("Terapija (neobvezno)")).toHaveCount(0);
    await expect(save).toHaveCount(0);
    await expect(close).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Dodaj dodatek" })).toBeVisible();
  }

  await expectLockedRecord();
  await main.getByRole("link", { name: "Nazaj na karton" }).click();
  await expect(page).toHaveURL(animalUrl);
  await main
    .getByRole("link", { name: `Zdravstveni zapis – ${finalDiagnosis}`, exact: true })
    .click();
  await expect(page).toHaveURL(recordUrl);
  await expectLockedRecord();
});
