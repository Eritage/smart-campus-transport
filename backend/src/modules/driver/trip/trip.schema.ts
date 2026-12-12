import { z } from "zod";

export const updateLocationSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;

export const scanTicketSchema = z.object({
  // the QR code contains the ticket reference
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^OAU-[A-Z0-9]{8}$/, "Invalid ticket QR code"),
});
export type ScanTicketInput = z.infer<typeof scanTicketSchema>;
