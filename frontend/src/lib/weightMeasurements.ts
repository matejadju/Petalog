import { api } from "./api";

export type WeightMeasurement = { id: number; weightKg: string; measuredOn: string };
export type WeightMeasurementInput = Pick<WeightMeasurement, "weightKg" | "measuredOn">;

type LatestWeight = { measurement: WeightMeasurement | null; isOlderThan30Days: boolean };
export type CalculatedDose = {
  measurement: WeightMeasurement;
  isOlderThan30Days: boolean;
  totalMg: string;
};

function weightPath(animalId: number) {
  return `/animals/${animalId}/weight-measurements`;
}

export const listWeightMeasurements = (animalId: number) =>
  api<{ measurements: WeightMeasurement[] }>(weightPath(animalId));

export const getLatestWeight = (animalId: number) =>
  api<LatestWeight>(`${weightPath(animalId)}/latest`);

export const addWeightMeasurement = (animalId: number, body: WeightMeasurementInput) =>
  api<{ measurement: WeightMeasurement }>(weightPath(animalId), { method: "POST", body });

export const calculateWeightDose = (animalId: number, doseMgPerKg: string) =>
  api<CalculatedDose>(`${weightPath(animalId)}/dose`, { method: "POST", body: { doseMgPerKg } });

export function normalizeDecimal(value: string) {
  return value.trim().replace(",", ".");
}

export function isPositiveDecimal(value: string) {
  return /^\d+(?:\.\d+)?$/.test(value) && /[1-9]/.test(value);
}

export function formatDecimal(value: string) {
  return value.replace(".", ",");
}

export function appendDoseToTherapy(therapy: string, totalMg: string) {
  const dose = `${formatDecimal(totalMg)} mg`;
  return therapy ? `${therapy}${therapy.endsWith("\n") ? "" : "\n"}${dose}` : dose;
}
