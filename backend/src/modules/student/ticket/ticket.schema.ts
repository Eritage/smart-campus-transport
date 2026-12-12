import { z } from "zod";

export const phoneSchema = z
  .string()
  .min(10, "Phone number is required")
  .max(16)
  .regex(/^\+?\d+$/, "Phone number may only contain digits");

export const createTicketSchema = z.object({
  phone: phoneSchema,
  destinationStopId: z.uuid("Invalid destination stop id"),
  name: z.string().max(100).optional(),
});
export type CreateTicketInput = z.infer<typeof createTicketSchema>;

export const ticketReferenceParamSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^OAU-[A-Z0-9]{8}$/, "Invalid ticket reference"),
});

export const studentPhoneParamSchema = z.object({
  phone: phoneSchema,
});
