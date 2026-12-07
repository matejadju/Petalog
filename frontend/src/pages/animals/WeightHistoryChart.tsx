import { formatDate } from "../../lib/dates";
import { formatDecimal, type WeightMeasurement } from "../../lib/weightMeasurements";

export function WeightHistoryChart({ measurements }: { measurements: WeightMeasurement[] }) {
  const dates = measurements.map(({ measuredOn }) => Date.parse(measuredOn));
  const weights = measurements.map(({ weightKg }) => Number(weightKg));
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  const min = weights.reduce((lowest, weight) => Math.min(lowest, weight));
  const max = weights.reduce((highest, weight) => Math.max(highest, weight));
  const points = measurements.map(({ id }, index) => ({
    id,
    x:
      firstDate === lastDate
        ? 195
        : 64 + (260 * (dates[index] - firstDate)) / (lastDate - firstDate),
    y: min === max ? 64 : 112 - (88 * (weights[index] - min)) / (max - min),
  }));
  const firstLabel = formatDate(measurements[0].measuredOn);
  const lastLabel = formatDate(measurements[measurements.length - 1].measuredOn);

  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-semibold">Teža skozi čas</figcaption>
      <svg viewBox="0 0 360 150" className="w-full max-w-xl" aria-hidden="true">
        <path
          d="M56 18V116H336"
          fill="none"
          stroke="currentColor"
          className="text-muted-foreground"
        />
        <text x="8" y="13" fill="currentColor" fontSize="10">
          kg
        </text>
        <text x="52" y={min === max ? 67 : 28} textAnchor="end" fill="currentColor" fontSize="8">
          {formatDecimal(max.toFixed(2))}
        </text>
        {min !== max && (
          <text x="52" y="114" textAnchor="end" fill="currentColor" fontSize="8">
            {formatDecimal(min.toFixed(2))}
          </text>
        )}
        <polyline
          points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="text-primary"
        />
        {points.map(({ id, x, y }) => (
          <circle key={id} cx={x} cy={y} r="3" fill="currentColor" className="text-primary" />
        ))}
        <text
          x={firstDate === lastDate ? 195 : 64}
          y="135"
          textAnchor="middle"
          fill="currentColor"
          fontSize="10"
        >
          {firstLabel}
        </text>
        {firstDate !== lastDate && (
          <text x="324" y="135" textAnchor="middle" fill="currentColor" fontSize="10">
            {lastLabel}
          </text>
        )}
      </svg>
      <details className="text-sm">
        <summary className="cursor-pointer">Vse meritve</summary>
        <ul className="mt-2 space-y-1">
          {measurements.map(({ id, measuredOn, weightKg }) => (
            <li key={id}>
              {formatDate(measuredOn)} · {formatDecimal(weightKg)} kg
            </li>
          ))}
        </ul>
      </details>
    </figure>
  );
}
