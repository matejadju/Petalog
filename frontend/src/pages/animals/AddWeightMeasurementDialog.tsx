import { z } from "zod";
import { Btn } from "../../components/ui/Btn";
import { Dialog } from "../../components/ui/Dialog";
import { Field } from "../../components/ui/Field";
import { Note } from "../../components/ui/Note";
import { todayAtClinic } from "../../lib/dates";
import { useForm } from "../../lib/useForm";
import {
  addWeightMeasurement,
  isPositiveDecimal,
  normalizeDecimal,
} from "../../lib/weightMeasurements";

const schema = z.object({
  weightKg: z
    .string()
    .transform(normalizeDecimal)
    .refine(
      (value) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value) && isPositiveDecimal(value),
      "Vnesite težo, večjo od 0, z največ dvema decimalnima in desetimi celimi mesti.",
    ),
  measuredOn: z.iso
    .date({ error: "Vnesite veljaven datum meritve." })
    .refine((date) => date <= todayAtClinic(), "Datum meritve ne sme biti v prihodnosti."),
});

export function AddWeightMeasurementDialog({
  animalId,
  onClose,
  onAdded,
}: {
  animalId: number;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { field, formError, submitting, handleSubmit } = useForm(
    schema,
    { weightKg: "", measuredOn: todayAtClinic() },
    async (values) => {
      await addWeightMeasurement(animalId, values);
      onAdded();
    },
  );

  return (
    <Dialog
      title="Dodaj meritev teže"
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        {formError && <Note tone="bad">{formError}</Note>}
        <Field label="Teža (kg)" inputMode="decimal" required {...field("weightKg")} />
        <Field
          label="Datum meritve"
          type="date"
          max={todayAtClinic()}
          required
          {...field("measuredOn")}
        />
        <div className="flex justify-end gap-3">
          <Btn type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Prekliči
          </Btn>
          <Btn type="submit" disabled={submitting}>
            Shrani meritev
          </Btn>
        </div>
      </form>
    </Dialog>
  );
}
