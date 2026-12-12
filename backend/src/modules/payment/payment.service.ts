import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "../../config/db/index.js";
import { ENV } from "../../config/env.js";
import logger from "../../config/logger.js";
import {
  BAD_GATEWAY,
  BAD_REQUEST,
  FORBIDDEN,
  NOT_FOUND,
  UNAUTHORIZED,
} from "../../constants/http.js";
import { MessageKey } from "../../constants/messageKeys.js";
import { messages } from "../../constants/messages.en.js";
import {
  PaymentProvider,
  PaymentStatus,
  TicketStatus,
} from "../../generated/prisma/client.js";
import { emitToAdmins } from "../../realtime/socket.js";
import { SocketEvent } from "../../realtime/events.js";
import appAssert from "../../utils/appAssert.js";
import { NotificationService } from "../notification/notification.service.js";
import { ticketIssuedMessages } from "../whatsapp/whatsapp.messages.js";
import { PaystackEvent } from "./payment.schema.js";

const PAYSTACK_BASE_URL = "https://api.paystack.co";

const toKobo = (naira: number) => Math.round(naira * 100);

const paystackRequest = async <T>(path: string, init?: RequestInit) => {
  const response = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${ENV.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const body = (await response.json()) as { status: boolean; message: string; data: T };
  if (!response.ok || !body.status) {
    logger.error({ path, body }, "Paystack request failed");
  }
  return { ok: response.ok && body.status, body };
};

export class PaymentService {
  static provider =
    ENV.PAYMENT_PROVIDER === "PAYSTACK"
      ? PaymentProvider.PAYSTACK
      : PaymentProvider.MOCK;

  /** Returns the URL the student opens to pay */
  static async initializePayment({
    reference,
    amount,
    phone,
  }: {
    reference: string;
    amount: number;
    phone: string;
  }) {
    if (PaymentService.provider === PaymentProvider.MOCK) {
      return `${ENV.APP_URL}/api/v1/payments/mock/${reference}`;
    }

    // Paystack requires an email; students are identified by phone, so use a placeholder address
    const { ok, body } = await paystackRequest<{ authorization_url: string }>(
      "/transaction/initialize",
      {
        method: "POST",
        body: JSON.stringify({
          email: `${phone}@${ENV.PAYSTACK_PLACEHOLDER_EMAIL_DOMAIN}`,
          amount: toKobo(amount),
          reference,
          currency: "NGN",
          callback_url: `${ENV.APP_URL}/api/v1/payments/paystack/callback`,
          metadata: { phone, ticketReference: reference },
        }),
      }
    );

    appAssert(
      ok,
      BAD_GATEWAY,
      messages[MessageKey.PAYMENT_INIT_FAILED],
      MessageKey.PAYMENT_INIT_FAILED
    );
    return body.data.authorization_url;
  }

  static verifyPaystackSignature(rawBody: Buffer | undefined, signature?: string) {
    appAssert(
      rawBody && signature && ENV.PAYSTACK_SECRET_KEY,
      UNAUTHORIZED,
      messages[MessageKey.PAYMENT_SIGNATURE_INVALID],
      MessageKey.PAYMENT_SIGNATURE_INVALID
    );

    const expected = createHmac("sha512", ENV.PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest("hex");

    appAssert(
      expected.length === signature.length &&
        timingSafeEqual(Buffer.from(expected), Buffer.from(signature)),
      UNAUTHORIZED,
      messages[MessageKey.PAYMENT_SIGNATURE_INVALID],
      MessageKey.PAYMENT_SIGNATURE_INVALID
    );
  }

  static async handlePaystackEvent(event: PaystackEvent) {
    if (event.event !== "charge.success") return { ignored: true };
    return PaymentService.confirmPayment(
      event.data.reference,
      event.data.amount,
      event
    );
  }

  /** Used by the Paystack redirect (callback_url) as a backup to the webhook */
  static async verifyPaystackTransaction(reference: string) {
    const { ok, body } = await paystackRequest<{ status: string; amount: number }>(
      `/transaction/verify/${encodeURIComponent(reference)}`
    );
    if (!ok || body.data.status !== "success") return { confirmed: false };
    await PaymentService.confirmPayment(reference, body.data.amount, body.data);
    return { confirmed: true };
  }

  static async confirmMockPayment(reference: string) {
    appAssert(
      PaymentService.provider === PaymentProvider.MOCK,
      FORBIDDEN,
      messages[MessageKey.MOCK_PAYMENTS_DISABLED],
      MessageKey.MOCK_PAYMENTS_DISABLED
    );
    return PaymentService.confirmPayment(reference, undefined, { mock: true });
  }

  /**
   * Idempotent: only the first confirmation for a reference flips PENDING -> SUCCESS
   * and issues the ticket. Repeated webhooks are acknowledged and ignored.
   */
  static async confirmPayment(
    reference: string,
    amountInKobo: number | undefined,
    rawEvent: unknown
  ) {
    const payment = await prisma.payment.findUnique({
      where: { reference },
      include: { ticket: true },
    });

    appAssert(
      payment,
      NOT_FOUND,
      messages[MessageKey.PAYMENT_NOT_FOUND],
      MessageKey.PAYMENT_NOT_FOUND
    );

    if (payment.status === PaymentStatus.SUCCESS) {
      return { alreadyProcessed: true, ticketReference: payment.ticket.reference };
    }

    if (amountInKobo !== undefined) {
      appAssert(
        amountInKobo >= toKobo(payment.amount),
        BAD_REQUEST,
        messages[MessageKey.PAYMENT_AMOUNT_MISMATCH],
        MessageKey.PAYMENT_AMOUNT_MISMATCH
      );
    }

    const paidAt = new Date();
    const ticket = await prisma.$transaction(async (tx) => {
      const updated = await tx.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: {
          status: PaymentStatus.SUCCESS,
          paidAt,
          rawEvent: JSON.parse(JSON.stringify(rawEvent ?? {})),
        },
      });
      if (updated.count === 0) return null; // a concurrent webhook won the race

      return tx.ticket.update({
        where: { id: payment.ticketId },
        data: { status: TicketStatus.PAID, paidAt },
        include: {
          student: { select: { phone: true } },
          destinationStop: { select: { name: true } },
        },
      });
    });

    if (!ticket) {
      return { alreadyProcessed: true, ticketReference: payment.ticket.reference };
    }

    emitToAdmins(SocketEvent.TICKET_PAID, {
      reference: ticket.reference,
      fare: ticket.fare,
      destination: ticket.destinationStop.name,
    });
    void NotificationService.notifyStudent(
      ticket.student.phone,
      ticketIssuedMessages(ticket)
    );

    return { alreadyProcessed: false, ticketReference: ticket.reference };
  }

  static async getMockCheckout(reference: string) {
    const payment = await prisma.payment.findUnique({
      where: { reference },
      include: { ticket: { include: { destinationStop: true } } },
    });
    appAssert(
      payment,
      NOT_FOUND,
      messages[MessageKey.PAYMENT_NOT_FOUND],
      MessageKey.PAYMENT_NOT_FOUND
    );
    return payment;
  }
}
