import { Request, Response } from "express";
import catchErrors from "../../utils/catchErrors.js";
import { apiResponse } from "../../utils/apiResponse.js";
import { MessageKey } from "../../constants/messageKeys.js";
import { messages } from "../../constants/messages.en.js";
import { OK } from "../../constants/http.js";
import { PaymentStatus } from "../../generated/prisma/client.js";
import {
  paymentReferenceParamSchema,
  paystackCallbackQuerySchema,
  paystackEventSchema,
} from "./payment.schema.js";
import { PaymentService } from "./payment.service.js";
import { mockCheckoutPage, paymentResultPage } from "./payment.pages.js";

export class PaymentController {
  /** Paystack -> us. Signature is verified against the raw body before anything else. */
  paystackWebhookHandler = catchErrors(async (req: Request, res: Response) => {
    PaymentService.verifyPaystackSignature(
      req.rawBody,
      req.headers["x-paystack-signature"] as string | undefined
    );
    const event = paystackEventSchema.parse(req.body);

    const result = await PaymentService.handlePaystackEvent(event);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.PAYMENT_CONFIRMED],
        data: result,
        code: MessageKey.PAYMENT_CONFIRMED,
      })
    );
  });

  paystackCallbackHandler = catchErrors(async (req: Request, res: Response) => {
    const { reference } = paystackCallbackQuerySchema.parse(req.query);

    const { confirmed } = await PaymentService.verifyPaystackTransaction(reference);

    res.status(OK).type("html").send(paymentResultPage(confirmed, reference));
  });

  mockCheckoutHandler = catchErrors(async (req: Request, res: Response) => {
    const { reference } = paymentReferenceParamSchema.parse(req.params);

    const payment = await PaymentService.getMockCheckout(reference);

    res.status(OK).type("html").send(
      mockCheckoutPage({
        reference,
        amount: payment.amount,
        destination: payment.ticket.destinationStop.name,
        paid: payment.status === PaymentStatus.SUCCESS,
      })
    );
  });

  /** Simulates the provider webhook. Accepts form posts (checkout page) and JSON (Postman / frontend). */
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
    res.status(OK).type("html").send(paymentResultPage(true, reference));
  });
}
