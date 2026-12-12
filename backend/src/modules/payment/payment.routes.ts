import { Router } from "express";
import { publicIpLimiter } from "../../utils/rateLimiters.js";
import { PaymentController } from "./payment.controller.js";

const paymentRouter = Router();
const paymentController = new PaymentController();

paymentRouter.post("/paystack/webhook", paymentController.paystackWebhookHandler);
paymentRouter.get("/paystack/callback", paymentController.paystackCallbackHandler);
paymentRouter.get("/mock/:reference", publicIpLimiter, paymentController.mockCheckoutHandler);
paymentRouter.post("/mock/:reference/confirm", publicIpLimiter, paymentController.mockConfirmHandler);

export default paymentRouter;
