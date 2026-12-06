import { useEffect, useRef, useState } from "react";
import { Btn } from "../../components/ui/Btn";
import { Field } from "../../components/ui/Field";
import { Note } from "../../components/ui/Note";
import { formatDate } from "../../lib/dates";
import {
  calculateWeightDose,
  formatDecimal,
  getLatestWeight,
  isPositiveDecimal,
  normalizeDecimal,
  type CalculatedDose,
} from "../../lib/weightMeasurements";

export function DoseCalculator({
  animalId,
  onInsert,
}: {
  animalId: number;
  onInsert: (totalMg: string) => void;
}) {
  const [latest, setLatest] = useState<Awaited<ReturnType<typeof getLatestWeight>> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [result, setResult] = useState<CalculatedDose | null>(null);
  const [doseError, setDoseError] = useState<string | null>(null);
  const inputRevision = useRef(0);
  const dose = normalizeDecimal(input);
  const valid = isPositiveDecimal(dose);
  const hasMeasurement = Boolean(latest?.measurement);

  useEffect(() => {
    let active = true;
    getLatestWeight(animalId)
      .then((response) => {
        if (active) setLatest(response);
      })
      .catch((error: Error) => {
        if (active) setLoadError(error.message);
      });
    return () => {
      active = false;
    };
  }, [animalId]);

  useEffect(() => {
    if (!hasMeasurement || !valid) return;

    let active = true;
    const revision = inputRevision.current;
    const timer = window.setTimeout(() => {
      calculateWeightDose(animalId, dose)
        .then((response) => {
          if (active && revision === inputRevision.current) setResult(response);
        })
        .catch((error: Error) => {
          if (active && revision === inputRevision.current) setDoseError(error.message);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [animalId, dose, hasMeasurement, valid]);

  const current = result ?? latest;
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-semibold">Kalkulator odmerka</legend>
      {loadError && <Note tone="bad">{loadError}</Note>}
      {!latest && !loadError && <p role="status">Nalaganje zadnje meritve …</p>}
      {latest && !latest.measurement && (
        <p>Za izračun odmerka najprej vnesite težo v kartonu živali.</p>
      )}
      {current?.measurement && (
        <p className="text-sm">
          Zadnja meritev: {formatDecimal(current.measurement.weightKg)} kg ·{" "}
          {formatDate(current.measurement.measuredOn)}
        </p>
      )}
      {current?.isOlderThan30Days && (
        <Note tone="warn">Zadnja meritev teže je starejša od 30 dni</Note>
      )}
      {hasMeasurement && (
        <Field
          label="Odmerek (mg/kg)"
          inputMode="decimal"
          value={input}
          error={dose && !valid ? "Vnesite decimalno vrednost, večjo od 0." : undefined}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          onChange={(event) => {
            const value = event.target.value;
            if (normalizeDecimal(value) !== dose) {
              inputRevision.current += 1;
              setResult(null);
              setDoseError(null);
            }
            setInput(value);
          }}
        />
      )}
      {doseError && <Note tone="bad">{doseError}</Note>}
      <p className="text-sm" role="status">
        {result
          ? `Skupni odmerek: ${formatDecimal(result.totalMg)} mg`
          : hasMeasurement && valid && !doseError
            ? "Izračun …"
            : ""}
      </p>
      {hasMeasurement && (
        <Btn
          type="button"
          className="self-start"
          variant="secondary"
          disabled={!result}
          onClick={() => {
            if (result) onInsert(result.totalMg);
          }}
        >
          Vstavi v terapijo
        </Btn>
      )}
    </fieldset>
  );
}
