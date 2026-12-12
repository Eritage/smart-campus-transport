import { z } from "zod";

export const paymentReferenceParamSchema = z.object({
  reference: z.string().trim().toUpperCase().min(5).max(50),
});

export const novacCallbackQuerySchema = z.object({
  reference: z.string().trim().toUpperCase().min(5).max(50),
});

/** Novac webhook body (only the fields we use; everything else is kept) */
export const novacWebhookSchema = z
  .object({
    notify: z.string().optional(),
    notifyType: z.string().optional(),
    data: z
      .object({
        transactionReference: z.string(),
        status: z.string().optional(),
        amount: z.number().optional(),
      })
      .loose(),
  })
  .loose();
export type NovacWebhookEvent = z.infer<typeof novacWebhookSchema>;

/** GET /api/v1/checkout/{ref}/verify response */
export type NovacVerifyResponse = {
  status: boolean;
  message: string;
  data?: {
    status:
      | "pending"
      | "verification_pending"
      | "successful"
      | "failed"
      | "abandoned"
      | "reversed";
    transactionReference: string;
    amount: number;
    chargedAmount?: number;
    currency?: string;
    domain?: "live" | "test";
  };
};

/** POST /api/v1/initiate response */
export type NovacInitiateResponse = {
  status: boolean;
  message: string;
  data?: { transactionReference: string; paymentRedirectUrl: string };
};
