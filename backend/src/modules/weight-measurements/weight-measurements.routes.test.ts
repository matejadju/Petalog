import { Socket } from "node:net";
import { IncomingMessage, ServerResponse } from "node:http";
import { Prisma, type Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { signToken } from "../auth/auth.token.js";

vi.mock("../../config/index.js", () => ({ env: { JWT_SECRET: "weight-route-test" } }));
vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    animal: { findUnique: vi.fn() },
    weightMeasurement: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  },
}));

const animal = {
  id: 7,
  ownerId: 4,
  name: "Luna",
  species: "DOG" as const,
  sex: "FEMALE" as const,
  breed: null,
  dateOfBirth: null,
  microchipNumber: null,
  createdAt: new Date("2024-01-01"),
};
const measurement = {
  id: 11,
  animalId: 7,
  recordedById: 2,
  weightKg: new Prisma.Decimal("12.50"),
  measuredOn: new Date("2024-02-29"),
  createdAt: new Date("2024-03-01"),
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(prisma.animal.findUnique).mockResolvedValue(animal);
});

function request({
  role,
  suffix = "",
  id = "7",
  body,
}: {
  role?: Role;
  suffix?: string;
  id?: string;
  body?: object;
} = {}) {
  // Dispatch through Express without opening a network connection.
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  req.method = body ? "POST" : "GET";
  req.url = `/api/animals/${id}/weight-measurements${suffix}`;
  req.httpVersionMajor = 1;
  req.httpVersionMinor = 1;
  if (role) {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 2,
      role,
      firstName: "Ana",
      lastName: "Novak",
      email: "ana@example.test",
      phone: null,
      passwordHash: "fixture",
      isActive: true,
      createdAt: new Date("2024-01-01"),
    });
    req.headers.cookie = `token=${signToken({ userId: 2, role }, "weight-route-test")}`;
  }
  if (body) {
    const data = Buffer.from(JSON.stringify(body));
    req.headers["content-type"] = "application/json";
    req.headers["content-length"] = String(data.length);
    req.push(data);
  }
  req.push(null);
  const res = new ServerResponse(req);
  return new Promise<{ status: number; json: () => unknown }>((resolve) => {
    res.end = (chunk?: unknown) => {
      const text = typeof chunk === "string" || Buffer.isBuffer(chunk) ? chunk.toString() : "";
      resolve({ status: res.statusCode, json: () => JSON.parse(text) });
      socket.destroy();
      return res;
    };
    app(req, res);
  });
}

describe("weight measurement routes", () => {
  it("returns 401 without a session", async () => {
    expect((await request()).status).toBe(401);
    expect(prisma.animal.findUnique).not.toHaveBeenCalled();
  });

  it.each(["OWNER", "RECEPTIONIST", "ADMIN"] as const)("returns 403 for %s", async (role) => {
    expect((await request({ role })).status).toBe(403);
    expect(prisma.weightMeasurement.findMany).not.toHaveBeenCalled();
  });

  it("returns 404 if the animal does not exist", async () => {
    vi.mocked(prisma.animal.findUnique).mockResolvedValue(null);
    expect((await request({ role: "VETERINARIAN" })).status).toBe(404);
  });

  it.each([
    ["7", { weightKg: "12.345", measuredOn: "2024-02-29" }, "weightKg"],
    ["7", { weightKg: "12.50", measuredOn: "2024-02-30" }, "measuredOn"],
    ["0", { weightKg: "12.50", measuredOn: "2024-02-29" }, "id"],
  ] as const)("rejects an invalid measurement without writing", async (id, body, field) => {
    const response = await request({ role: "VETERINARIAN", id, body });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ details: [expect.objectContaining({ field })] });
    expect(prisma.weightMeasurement.create).not.toHaveBeenCalled();
  });

  it("returns an empty history and no latest measurement", async () => {
    vi.mocked(prisma.weightMeasurement.findMany).mockResolvedValue([]);
    vi.mocked(prisma.weightMeasurement.findFirst).mockResolvedValue(null);
    const history = await request({ role: "VETERINARIAN" });
    const latest = await request({ role: "VETERINARIAN", suffix: "/latest" });
    expect(history.status).toBe(200);
    expect(latest.status).toBe(200);
    expect(await history.json()).toEqual({ measurements: [] });
    expect(await latest.json()).toEqual({ measurement: null, isOlderThan30Days: false });
  });

  it("creates a measurement using the route animal and authenticated author", async () => {
    vi.mocked(prisma.weightMeasurement.create).mockResolvedValue(measurement);
    const body = { weightKg: "12.50", measuredOn: "2024-02-29" };
    const response = await request({ role: "VETERINARIAN", body });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ measurement: { id: 11, ...body } });
    expect(prisma.weightMeasurement.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        animalId: 7,
        recordedById: 2,
        weightKg: body.weightKg,
        measuredOn: new Date("2024-02-29T00:00:00.000Z"),
      },
    });
  });

  it("rejects a zero dose without querying or writing measurements", async () => {
    const response = await request({
      role: "VETERINARIAN",
      suffix: "/dose",
      body: { doseMgPerKg: "0" },
    });
    expect(response.status).toBe(400);
    expect(prisma.weightMeasurement.findFirst).not.toHaveBeenCalled();
    expect(prisma.weightMeasurement.create).not.toHaveBeenCalled();
  });

  it("returns 200 for a calculation and 409 without a measurement", async () => {
    vi.mocked(prisma.weightMeasurement.findFirst)
      .mockResolvedValueOnce(measurement)
      .mockResolvedValueOnce(null);
    const input = { role: "VETERINARIAN", suffix: "/dose", body: { doseMgPerKg: "10" } } as const;
    const response = await request(input);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ totalMg: "125.00" });
    expect((await request(input)).status).toBe(409);
    expect(prisma.weightMeasurement.create).not.toHaveBeenCalled();
  });
});
