import { Prisma } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../lib/prisma.js";
import {
  calculateDose,
  getLatestWeightMeasurement,
  listWeightMeasurements,
} from "./weight-measurements.service.js";

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    animal: { findUnique: vi.fn() },
    weightMeasurement: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  },
}));

const user = { id: 2, role: "VETERINARIAN" as const };
const measurement = {
  id: 1,
  animalId: 7,
  recordedById: user.id,
  weightKg: new Prisma.Decimal("12.50"),
  measuredOn: new Date("2026-04-14"),
  createdAt: new Date("2026-04-14"),
};

afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe("weight measurement queries", () => {
  function mockAnimal() {
    vi.mocked(prisma.animal.findUnique).mockResolvedValue({
      id: 7,
      ownerId: 4,
      name: "Luna",
      species: "DOG",
      sex: "FEMALE",
      breed: null,
      dateOfBirth: null,
      microchipNumber: null,
      createdAt: new Date("2026-01-01"),
    });
  }

  it("scopes history to the requested animal and orders by date, time and ID", async () => {
    mockAnimal();
    vi.mocked(prisma.weightMeasurement.findMany).mockResolvedValue([
      { ...measurement, id: 5, measuredOn: new Date("2026-04-13") },
      measurement,
      { ...measurement, id: 3 },
      { ...measurement, id: 2, createdAt: new Date("2026-04-14T12:00:00Z") },
    ]);
    const history = await listWeightMeasurements(7, user);
    expect(history.map(({ id }) => id)).toEqual([5, 1, 3, 2]);
    expect(history[1]).toEqual({ id: 1, weightKg: "12.50", measuredOn: "2026-04-14" });
    expect(prisma.weightMeasurement.findMany).toHaveBeenCalledWith({
      where: { animalId: 7 },
      orderBy: [{ measuredOn: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
  });

  it.each([
    ["10", "125.00"],
    ["1.234", "15.43"],
    ["1.23399", "15.42"],
  ])("calculates %s mg/kg without rounding the input", async (dose, totalMg) => {
    mockAnimal();
    vi.mocked(prisma.weightMeasurement.findFirst).mockResolvedValue(measurement);
    await expect(calculateDose(7, dose, user)).resolves.toMatchObject({ totalMg });
  });

  it("calculates from animal-specific reads, rounds once and leaves measurements untouched", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-14T22:30:00Z"));
    mockAnimal();
    vi.mocked(prisma.weightMeasurement.findFirst)
      .mockResolvedValueOnce(measurement)
      .mockResolvedValueOnce({
        ...measurement,
        id: 2,
        animalId: 8,
        weightKg: new Prisma.Decimal("10"),
        measuredOn: new Date("2026-04-15"),
      })
      .mockResolvedValueOnce(null);

    await expect(calculateDose(7, "1.234", user)).resolves.toMatchObject({
      totalMg: "15.43",
      isOlderThan30Days: true,
    });
    await expect(calculateDose(8, "10", user)).resolves.toMatchObject({
      totalMg: "100.00",
      isOlderThan30Days: false,
    });
    await expect(calculateDose(9, "10", user)).rejects.toMatchObject({ status: 409 });
    expect(
      vi.mocked(prisma.weightMeasurement.findFirst).mock.calls.map(([query]) => query),
    ).toEqual(
      [7, 8, 9].map((animalId) => ({
        where: { animalId },
        orderBy: [{ measuredOn: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      })),
    );
    expect(prisma.weightMeasurement.create).not.toHaveBeenCalled();
  });

  it("counts calendar days across the switch to daylight saving time", async () => {
    vi.useFakeTimers();
    mockAnimal();
    vi.mocked(prisma.weightMeasurement.findFirst).mockResolvedValue({
      ...measurement,
      measuredOn: new Date("2026-03-10"),
    });

    vi.setSystemTime(new Date("2026-04-08T22:15:00Z"));
    await expect(getLatestWeightMeasurement(7, user)).resolves.toMatchObject({
      isOlderThan30Days: false,
    });
    vi.setSystemTime(new Date("2026-04-09T22:15:00Z"));
    await expect(getLatestWeightMeasurement(7, user)).resolves.toMatchObject({
      isOlderThan30Days: true,
    });
  });
});
