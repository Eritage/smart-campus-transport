import { z } from "zod";

export const paymentReferenceParamSchema = z.object({
  reference: z.string().trim().toUpperCase().min(5).max(40),
});

export const paystackCallbackQuerySchema = z.object({
  reference: z.string().trim().toUpperCase().min(5).max(40),
});

export const paystackEventSchema = z.object({
  event: z.string(),
  data: z
    .object({
      reference: z.string(),
      amount: z.number(),
      status: z.string().optional(),
    })
    .loose(),
});
export type PaystackEvent = z.infer<typeof paystackEventSchema>;
