import type { Request, Response } from "express";
import { idParamSchema } from "../../lib/validation.js";
import { doseSchema, weightMeasurementSchema } from "./weight-measurements.schemas.js";
import {
  calculateDose,
  createWeightMeasurement,
  getLatestWeightMeasurement,
  listWeightMeasurements,
} from "./weight-measurements.service.js";

export async function list(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  res.json({ measurements: await listWeightMeasurements(id, req.user!) });
}

export async function latest(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  res.json(await getLatestWeightMeasurement(id, req.user!));
}

export async function create(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const input = weightMeasurementSchema.parse(req.body ?? {});
  res.status(201).json({ measurement: await createWeightMeasurement(id, input, req.user!) });
}

export async function dose(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const { doseMgPerKg } = doseSchema.parse(req.body ?? {});
  res.json(await calculateDose(id, doseMgPerKg, req.user!));
}
