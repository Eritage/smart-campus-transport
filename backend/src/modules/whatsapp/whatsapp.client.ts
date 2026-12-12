import { ENV, isWhatsappEnabled } from "../../config/env.js";
import logger from "../../config/logger.js";
import { BotReply } from "./whatsapp.types.js";

const MAX_TITLE = 24; // WhatsApp limit for button / row titles

const truncate = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

const toWhatsappPayload = (to: string, reply: BotReply) => {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };

  switch (reply.type) {
    case "text":
      return { ...base, type: "text", text: { body: reply.text } };
    case "image":
      return {
        ...base,
        type: "image",
        image: { link: reply.url, caption: reply.caption },
      };
    case "buttons":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "button",
          body: { text: reply.text },
          action: {
            buttons: reply.buttons.slice(0, 3).map((button) => ({
              type: "reply",
              reply: { id: button.id, title: truncate(button.title, 20) },
            })),
          },
        },
      };
    case "list":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: reply.text },
          action: {
            button: truncate(reply.buttonLabel, 20),
            sections: [
              {
                title: "Options",
                rows: reply.rows.slice(0, 10).map((row) => ({
                  id: row.id,
                  title: truncate(row.title, MAX_TITLE),
                  description: row.description
                    ? truncate(row.description, 72)
                    : undefined,
                })),
              },
            ],
          },
        },
      };
  }
};

export class WhatsappClient {
  /** Sends replies in order. Failures are logged, never thrown, so a WhatsApp outage can't break the API. */
  static async send(phone: string, replies: BotReply[]) {
    if (!isWhatsappEnabled) return;

    const url = `https://graph.facebook.com/${ENV.WHATSAPP_GRAPH_VERSION}/${ENV.WHATSAPP_PHONE_NUMBER_ID}/messages`;

    for (const reply of replies) {
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${ENV.WHATSAPP_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(toWhatsappPayload(phone, reply)),
        });
        if (!response.ok) {
          logger.warn(
            { status: response.status, body: await response.text() },
            "WhatsApp send failed"
          );
        }
      } catch (error) {
        logger.error({ err: error }, "WhatsApp send error");
      }
    }
  }
}
