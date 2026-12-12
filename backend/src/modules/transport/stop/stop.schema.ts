import { z } from "zod";
import { StopType } from "../../../generated/prisma/enums.js";

export const createStopSchema = z.object({
  name: z.string().min(2, "Stop name is required").max(100),
  code: z
    .string()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9_-]+$/i, "Code may only contain letters, numbers, - and _")
    .toUpperCase(),
  type: z.enum(StopType, "Invalid stop type").default(StopType.CAMPUS),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  fare: z.coerce.number().min(0, "Fare cannot be negative"),
});
export type CreateStopInput = z.infer<typeof createStopSchema>;

export const updateStopSchema = createStopSchema
  .extend({ isActive: z.boolean() })
  .partial();
export type UpdateStopInput = z.infer<typeof updateStopSchema>;

export const stopIdParamSchema = z.object({
  stopId: z.uuid("Invalid stop id"),
});

export const nearestStopQuerySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});
export type NearestStopQuery = z.infer<typeof nearestStopQuerySchema>;
