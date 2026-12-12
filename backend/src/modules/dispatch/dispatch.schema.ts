import { z } from "zod";

export const createDispatchSchema = z.object({
  busId: z.uuid("Invalid bus id"),
  stopId: z.uuid("Invalid stop id"),
});
export type CreateDispatchInput = z.infer<typeof createDispatchSchema>;

export const dispatchIdParamSchema = z.object({
  dispatchId: z.uuid("Invalid dispatch id"),
});
