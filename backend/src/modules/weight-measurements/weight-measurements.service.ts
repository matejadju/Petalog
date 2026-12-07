import type { Prisma, Role, WeightMeasurement } from "@prisma/client";
import { addDays, todayAtClinic, toIsoDate } from "../../lib/dates.js";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { findViewableAnimal } from "../animals/animals.service.js";
import type { WeightMeasurementInput } from "./weight-measurements.schemas.js";

type Viewer = { id: number; role: Role };

function measurementOrder(
  direction: Prisma.SortOrder,
): Prisma.WeightMeasurementOrderByWithRelationInput[] {
  return [{ measuredOn: direction }, { createdAt: direction }, { id: direction }];
}

function toResponse({ id, weightKg, measuredOn }: WeightMeasurement) {
  return { id, weightKg: weightKg.toFixed(2), measuredOn: toIsoDate(measuredOn) };
}

export async function listWeightMeasurements(animalId: number, user: Viewer) {
  await findViewableAnimal(animalId, user);
  const measurements = await prisma.weightMeasurement.findMany({
    where: { animalId },
    orderBy: measurementOrder("asc"),
  });
  return measurements.map(toResponse);
}

export async function getLatestWeightMeasurement(animalId: number, user: Viewer) {
  await findViewableAnimal(animalId, user);
  const latest = await prisma.weightMeasurement.findFirst({
    where: { animalId },
    orderBy: measurementOrder("desc"),
  });
  const measurement = latest ? toResponse(latest) : null;
  return {
    measurement,
    isOlderThan30Days:
      measurement !== null && todayAtClinic() > addDays(measurement.measuredOn, 30),
  };
}

export async function createWeightMeasurement(
  animalId: number,
  input: WeightMeasurementInput,
  user: Viewer,
) {
  await findViewableAnimal(animalId, user);
  const measurement = await prisma.weightMeasurement.create({
    data: {
      animalId,
      recordedById: user.id,
      weightKg: input.weightKg,
      measuredOn: new Date(`${input.measuredOn}T00:00:00.000Z`),
    },
  });
  return toResponse(measurement);
}

export async function calculateDose(animalId: number, doseMgPerKg: string, user: Viewer) {
  const latest = await getLatestWeightMeasurement(animalId, user);
  if (!latest.measurement) {
    throw new AppError(409, "Za izračun odmerka najprej vnesite težo živali");
  }

  const [whole, fraction = ""] = doseMgPerKg.split(".");
  // The weight already has two decimal places. Division removes only the scale of mg/kg.
  const weightInHundredths = BigInt(latest.measurement.weightKg.replace(".", ""));
  const product = weightInHundredths * BigInt(whole + fraction);
  const divisor = 10n ** BigInt(fraction.length);
  let hundredths = product / divisor;
  if ((product % divisor) * 2n >= divisor) {
    hundredths += 1n;
  }
  const digits = hundredths.toString().padStart(3, "0");
  const totalMg = `${digits.slice(0, -2)}.${digits.slice(-2)}`;
  return { ...latest, totalMg };
}
