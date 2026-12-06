import { z } from "zod";
import { todayAtClinic } from "../../lib/dates.js";

const isPositive = (value: string) => /[1-9]/.test(value);

export const weightMeasurementSchema = z.object({
  weightKg: z
    .string({ error: "Teža je obvezna" })
    .regex(
      /^\d{1,10}(?:\.\d{1,2})?$/,
      "Vnesite težo z največ dvema decimalnima mestoma in desetimi mesti pred piko",
    )
    .refine(isPositive, "Teža mora biti večja od 0"),
  measuredOn: z.iso
    .date({ error: "Datum meritve ni veljaven" })
    .refine((date) => date <= todayAtClinic(), "Datum meritve ne sme biti v prihodnosti"),
});

export const doseSchema = z.object({
  doseMgPerKg: z
    .string({ error: "Vrednost v mg/kg je obvezna" })
    .regex(/^\d+(?:\.\d+)?$/, "Vnesite pozitivno decimalno vrednost v mg/kg")
    .refine(isPositive, "Vrednost v mg/kg mora biti večja od 0"),
});

export type WeightMeasurementInput = z.infer<typeof weightMeasurementSchema>;
