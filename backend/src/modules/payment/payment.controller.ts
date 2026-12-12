import { Request, Response } from "express";
import catchErrors from "../../utils/catchErrors.js";
import { apiResponse } from "../../utils/apiResponse.js";
import { MessageKey } from "../../constants/messageKeys.js";
import { messages } from "../../constants/messages.en.js";
import { OK } from "../../constants/http.js";
import { PaymentStatus } from "../../generated/prisma/client.js";
import logger from "../../config/logger.js";
import {
  novacCallbackQuerySchema,
  novacWebhookSchema,
  paymentReferenceParamSchema,
} from "./payment.schema.js";
import { PaymentService } from "./payment.service.js";
import { mockCheckoutPage, paymentResultPage } from "./payment.pages.js";

export class PaymentController {
  /**
   * Novac -> us. Always answer 200 quickly (Novac retries 3x on non-200),
   * then verify the transaction with Novac before issuing anything.
   */
  novacWebhookHandler = catchErrors(async (req: Request, res: Response) => {
    PaymentService.checkWebhookSource(req.ip);
    const event = novacWebhookSchema.parse(req.body);

    res.status(OK).json({ received: true });

    PaymentService.handleNovacWebhook(event).catch((error) =>
      logger.error({ err: error }, "Failed to process Novac webhook")
    );
  });

  /** Student's browser lands here after paying (redirectUrl) */
  novacCallbackHandler = catchErrors(async (req: Request, res: Response) => {
    const { reference } = novacCallbackQuerySchema.parse(req.query);

    const { confirmed } = await PaymentService.verifyNovacTransaction(reference);

    res.status(OK).type("html").send(paymentResultPage(confirmed, reference));
  });

  mockCheckoutHandler = catchErrors(async (req: Request, res: Response) => {
    const { reference } = paymentReferenceParamSchema.parse(req.params);

    const payment = await PaymentService.getMockCheckout(reference);

    res.status(OK).type("html").send(
      mockCheckoutPage({
        reference: payment.reference,
        amount: payment.amount,
        destination: payment.ticket.destinationStop.name,
        paid: payment.status === PaymentStatus.SUCCESS,
      })
    );
  });

  /** Simulates a successful Novac payment. Accepts form posts (checkout page) and JSON (Postman / frontend). */
  mockConfirmHandler = catchErrors(async (req: Request, res: Response) => {
    const { reference } = paymentReferenceParamSchema.parse(req.params);

    const result = await PaymentService.confirmMockPayment(reference);

    if (req.is("application/json")) {
      res.status(OK).json(
        apiResponse({
          message: result.alreadyProcessed
            ? messages[MessageKey.PAYMENT_ALREADY_PROCESSED]
            : messages[MessageKey.PAYMENT_CONFIRMED],
          data: result,
          code: result.alreadyProcessed
            ? MessageKey.PAYMENT_ALREADY_PROCESSED
            : MessageKey.PAYMENT_CONFIRMED,
        })
      );
      return;
    }
    res.status(OK).type("html").send(paymentResultPage(true, result.ticketReference));
  });
}
