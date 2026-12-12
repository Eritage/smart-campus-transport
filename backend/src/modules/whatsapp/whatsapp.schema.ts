import { z } from "zod";
import { phoneSchema } from "../student/ticket/ticket.schema.js";

export const verifyWebhookQuerySchema = z.object({
  "hub.mode": z.string(),
  "hub.verify_token": z.string(),
  "hub.challenge": z.string(),
});

export const simulateChatSchema = z
  .object({
    phone: phoneSchema,
    name: z.string().max(100).optional(),
    text: z.string().max(1000).optional(),
    replyId: z.string().max(100).optional(),
    location: z
      .object({
        latitude: z.coerce.number().min(-90).max(90),
        longitude: z.coerce.number().min(-180).max(180),
      })
      .optional(),
  })
  .refine((data) => data.text || data.replyId || data.location, {
    message: "Send text, replyId or location",
  });
export type SimulateChatInput = z.infer<typeof simulateChatSchema>;

/** Minimal shape of the WhatsApp Cloud API webhook payload we read */
export type WhatsappWebhookBody = {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: {
          from: string;
          type: string;
          text?: { body: string };
          interactive?: {
            button_reply?: { id: string };
            list_reply?: { id: string };
          };
          location?: { latitude: number; longitude: number };
        }[];
      };
    }[];
  }[];
};
