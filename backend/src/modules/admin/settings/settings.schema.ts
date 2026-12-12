import { z } from "zod";

const timeOfDay = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:mm format");

export const updateSettingsSchema = z
  .object({
    demandThreshold: z.coerce.number().int().min(1).max(200),
    morningPeakStart: timeOfDay,
    morningPeakEnd: timeOfDay,
    eveningPeakStart: timeOfDay,
    eveningPeakEnd: timeOfDay,
    ticketValidityHours: z.coerce.number().int().min(1).max(72),
  })
  .partial();
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
