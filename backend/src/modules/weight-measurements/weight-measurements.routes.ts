import { Router } from "express";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { create, dose, latest, list } from "./weight-measurements.controller.js";

export const weightMeasurementsRoutes = Router({ mergeParams: true });

weightMeasurementsRoutes.get(
  "/weight-measurements",
  requireAuth,
  requireRole("VETERINARIAN"),
  list,
);
weightMeasurementsRoutes.get(
  "/weight-measurements/latest",
  requireAuth,
  requireRole("VETERINARIAN"),
  latest,
);
weightMeasurementsRoutes.post(
  "/weight-measurements",
  requireAuth,
  requireRole("VETERINARIAN"),
  create,
);
weightMeasurementsRoutes.post(
  "/weight-measurements/dose",
  requireAuth,
  requireRole("VETERINARIAN"),
  dose,
);
