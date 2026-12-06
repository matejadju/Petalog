import { useEffect, useState } from "react";
import { Btn } from "../../components/ui/Btn";
import { Card } from "../../components/ui/Card";
import { Note } from "../../components/ui/Note";
import { formatDate } from "../../lib/dates";
import {
  formatDecimal,
  listWeightMeasurements,
  type WeightMeasurement,
} from "../../lib/weightMeasurements";
import { AddWeightMeasurementDialog } from "./AddWeightMeasurementDialog";
import { WeightHistoryChart } from "./WeightHistoryChart";

export function WeightMeasurementsCard({ animalId }: { animalId: number }) {
  const [measurements, setMeasurements] = useState<WeightMeasurement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    listWeightMeasurements(animalId)
      .then(({ measurements }) => {
        if (active) {
          setMeasurements(measurements);
          setError(null);
        }
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [animalId, revision]);

  const latest = measurements?.at(-1);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Meritve teže</h3>
        <Btn type="button" onClick={() => setAdding(true)}>
          Dodaj meritev
        </Btn>
      </div>
      {error && <Note tone="bad">{error}</Note>}
      {!measurements && !error && <p role="status">Nalaganje meritev …</p>}
      {measurements?.length === 0 && <p>Dodajte prvo meritev teže.</p>}
      {latest && (
        <p>
          Zadnja meritev: <strong>{formatDecimal(latest.weightKg)} kg</strong> ·{" "}
          {formatDate(latest.measuredOn)}
        </p>
      )}
      {measurements && measurements.length >= 2 && (
        <WeightHistoryChart measurements={measurements} />
      )}
      {adding && (
        <AddWeightMeasurementDialog
          animalId={animalId}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            setRevision((value) => value + 1);
          }}
        />
      )}
    </Card>
  );
}
