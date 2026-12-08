import { z } from "zod";

const animalId = z.int().positive();
const clinicDateFormatter = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Ljubljana",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function clinicDate(now: Date) {
  const parts = clinicDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === "year")!.value.padStart(4, "0");
  const month = parts.find((part) => part.type === "month")!.value;
  const day = parts.find((part) => part.type === "day")!.value;
  return `${year}-${month}-${day}`;
}

export const searchAnimalsInput = z.strictObject({
  query: z.string().trim().min(2, "Vnesite vsaj 2 znaka."),
});

export const getLatestWeightInput = z.strictObject({ animalId });

export function weightMeasurementInput(now: () => Date = () => new Date()) {
  return z.strictObject({
    animalId,
    weightKg: z.string()
      .regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Teža mora imeti največ 10 celih mest in 2 decimalki.")
      .refine((value) => /[1-9]/.test(value), "Teža mora biti večja od 0."),
    measuredOn: z.string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Uporabite obliko YYYY-MM-DD.")
      .pipe(z.iso.date({ error: "Datum meritve mora biti veljaven koledarski dan." })
        .pipe(z.string().refine(
          (date) => date <= clinicDate(now()),
          "Datum meritve ne sme biti v prihodnosti.",
        ))),
  });
}

export function recordWeightInput(demoAnimalId: number, now?: () => Date) {
  const schema = weightMeasurementInput(now);
  return schema.extend({
    animalId: schema.shape.animalId.refine(
      (id) => id === demoAnimalId,
      "Zapis je dovoljen samo za demonstracijsko žival.",
    ),
  });
}
