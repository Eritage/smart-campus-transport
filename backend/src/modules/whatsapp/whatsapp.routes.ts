import { Router } from "express";
import { publicIpLimiter } from "../../utils/rateLimiters.js";
import { WhatsappController } from "./whatsapp.controller.js";

const whatsappController = new WhatsappController();

export const whatsappWebhookRouter = Router();
whatsappWebhookRouter.get("/", whatsappController.verifyWebhookHandler);
whatsappWebhookRouter.post("/", whatsappController.receiveWebhookHandler);

export const chatRouter = Router();
chatRouter.post("/simulate", publicIpLimiter, whatsappController.simulateChatHandler);
