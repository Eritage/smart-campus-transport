import { z } from "zod";
import "dotenv/config";

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.trim().length > 0 ? value : undefined));

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    PORT: z.coerce.number().default(4000),
    // On Render, RENDER_EXTERNAL_URL is set automatically, so APP_URL can be left empty there
    APP_URL: z
      .url("APP_URL must be a valid URL starting with http:// or https://")
      .default(process.env.RENDER_EXTERNAL_URL ?? "http://localhost:4000"),
    APP_ORIGIN: z.string().default("*"),
    DATABASE_URL: z.url("DATABASE_URL must be a valid URL"),
    JWT_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    PAYMENT_PROVIDER: z.enum(["MOCK", "PAYSTACK"]).default("MOCK"),
    PAYSTACK_SECRET_KEY: optionalString,
    PAYSTACK_PLACEHOLDER_EMAIL_DOMAIN: z
      .string()
      .default("students.campustransport.ng"),
    WHATSAPP_TOKEN: optionalString,
    WHATSAPP_PHONE_NUMBER_ID: optionalString,
    WHATSAPP_VERIFY_TOKEN: z.string().default("campus-transport-verify"),
    WHATSAPP_APP_SECRET: optionalString,
    WHATSAPP_GRAPH_VERSION: z.string().default("v21.0"),
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENT_PROVIDER === "PAYSTACK" && !env.PAYSTACK_SECRET_KEY) {
      ctx.addIssue({
        path: ["PAYSTACK_SECRET_KEY"],
        code: "custom",
        message:
          "PAYSTACK_SECRET_KEY is required when PAYMENT_PROVIDER=PAYSTACK (use your sk_test_ key)",
      });
    }
  });

export const ENV = envSchema.parse(process.env);

export const isWhatsappEnabled = Boolean(
  ENV.WHATSAPP_TOKEN && ENV.WHATSAPP_PHONE_NUMBER_ID
);
