import { z } from "zod";
import { phoneSchema } from "../ticket/ticket.schema.js";

const ticketReference = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^OAU-[A-Z0-9]{8}$/, "Invalid ticket reference");

export const joinQueueSchema = z.object({
  phone: phoneSchema,
  ticketReference,
  stopId: z.uuid("Invalid stop id"),
});
export type JoinQueueInput = z.infer<typeof joinQueueSchema>;

export const leaveQueueSchema = z.object({
  phone: phoneSchema,
  ticketReference,
});
export type LeaveQueueInput = z.infer<typeof leaveQueueSchema>;

export const queueTicketParamSchema = z.object({
  ticketReference,
});
