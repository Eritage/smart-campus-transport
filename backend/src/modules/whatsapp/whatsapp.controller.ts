import { Request, Response } from "express";
import catchErrors from "../../utils/catchErrors.js";
import { apiResponse } from "../../utils/apiResponse.js";
import { MessageKey } from "../../constants/messageKeys.js";
import { messages } from "../../constants/messages.en.js";
import { OK } from "../../constants/http.js";
import { normalizePhone } from "../../utils/string.js";
import {
  simulateChatSchema,
  verifyWebhookQuerySchema,
  WhatsappWebhookBody,
} from "./whatsapp.schema.js";
import { WhatsappService } from "./whatsapp.service.js";
import { BotService } from "./whatsapp.bot.js";

export class WhatsappController {
  verifyWebhookHandler = catchErrors(async (req: Request, res: Response) => {
    const query = verifyWebhookQuerySchema.parse(req.query);

    WhatsappService.verifyWebhook(query["hub.mode"], query["hub.verify_token"]);

    res.status(OK).send(query["hub.challenge"]);
  });

  /** Acknowledge immediately (Meta retries slow webhooks), then process in the background */
  receiveWebhookHandler = catchErrors(async (req: Request, res: Response) => {
    WhatsappService.verifySignature(
      req.rawBody,
      req.headers["x-hub-signature-256"] as string | undefined
    );

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.WEBHOOK_RECEIVED],
        code: MessageKey.WEBHOOK_RECEIVED,
      })
    );

    void WhatsappService.processWebhook(req.body as WhatsappWebhookBody);
  });

  /** Web chat simulator: same bot, replies returned in the response instead of sent to WhatsApp */
  simulateChatHandler = catchErrors(async (req: Request, res: Response) => {
    const { phone, ...input } = simulateChatSchema.parse(req.body);

    const replies = await BotService.handleMessage(normalizePhone(phone), input);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.CHAT_REPLY],
        data: { replies },
        code: MessageKey.CHAT_REPLY,
      })
    );
  });
}
