import { createHmac, timingSafeEqual } from "node:crypto";
import { ENV } from "../../config/env.js";
import logger from "../../config/logger.js";
import { FORBIDDEN, UNAUTHORIZED } from "../../constants/http.js";
import { MessageKey } from "../../constants/messageKeys.js";
import { messages } from "../../constants/messages.en.js";
import appAssert from "../../utils/appAssert.js";
import { BotService } from "./whatsapp.bot.js";
import { WhatsappClient } from "./whatsapp.client.js";
import { WhatsappWebhookBody } from "./whatsapp.schema.js";
import { BotInput } from "./whatsapp.types.js";

export class WhatsappService {
  static verifyWebhook(mode: string, token: string) {
    appAssert(
      mode === "subscribe" && token === ENV.WHATSAPP_VERIFY_TOKEN,
      FORBIDDEN,
      messages[MessageKey.AUTH_FORBIDDEN],
      MessageKey.AUTH_FORBIDDEN
    );
  }

  /** Meta signs webhook bodies with the app secret (X-Hub-Signature-256). Skipped if no secret is configured. */
  static verifySignature(rawBody: Buffer | undefined, signature?: string) {
    if (!ENV.WHATSAPP_APP_SECRET) return;

    const expected =
      "sha256=" +
      createHmac("sha256", ENV.WHATSAPP_APP_SECRET)
        .update(rawBody ?? Buffer.alloc(0))
        .digest("hex");

    appAssert(
      signature &&
        signature.length === expected.length &&
        timingSafeEqual(Buffer.from(signature), Buffer.from(expected)),
      UNAUTHORIZED,
      messages[MessageKey.AUTH_UNAUTHORIZED],
      MessageKey.AUTH_UNAUTHORIZED
    );
  }

  static async processWebhook(body: WhatsappWebhookBody) {
    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        for (const message of value?.messages ?? []) {
          const name = value?.contacts?.find((c) => c.wa_id === message.from)?.profile?.name;

          const input: BotInput = { name };
          if (message.type === "text") input.text = message.text?.body;
          if (message.type === "interactive") {
            input.replyId =
              message.interactive?.button_reply?.id ?? message.interactive?.list_reply?.id;
          }
          if (message.type === "location" && message.location) {
            input.location = message.location;
          }
          if (!input.text && !input.replyId && !input.location) input.text = "menu";

          try {
            const replies = await BotService.handleMessage(message.from, input);
            await WhatsappClient.send(message.from, replies);
          } catch (error) {
            logger.error({ err: error }, "Failed to process WhatsApp message");
          }
        }
      }
    }
  }
}
