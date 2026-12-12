import { z } from "zod";

export const createBusSchema = z.object({
  label: z.string().min(2, "Bus label is required").max(20).toUpperCase(),
  plateNumber: z.string().min(5, "Plate number is required").max(12).toUpperCase(),
  capacity: z.coerce.number().int().min(1).max(100),
  driverId: z.uuid("Invalid driver id").optional(),
});
export type CreateBusInput = z.infer<typeof createBusSchema>;

export const updateBusSchema = z
  .object({
    label: z.string().min(2).max(20).toUpperCase(),
    plateNumber: z.string().min(5).max(12).toUpperCase(),
    capacity: z.coerce.number().int().min(1).max(100),
    driverId: z.uuid("Invalid driver id").nullable(),
    isActive: z.boolean(),
  })
  .partial();
export type UpdateBusInput = z.infer<typeof updateBusSchema>;

export const busIdParamSchema = z.object({
  busId: z.uuid("Invalid bus id"),
});
