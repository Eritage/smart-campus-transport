import { randomBytes } from "node:crypto";
import { prisma } from "../../config/db/index.js";
import { ENV } from "../../config/env.js";
import logger from "../../config/logger.js";
import {
  BAD_GATEWAY,
  BAD_REQUEST,
  FORBIDDEN,
  NOT_FOUND,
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
import {
  NovacInitiateResponse,
  NovacVerifyResponse,
  NovacWebhookEvent,
} from "./payment.schema.js";

const novacRequest = async <T>(path: string, apiKey: string, init?: RequestInit) => {
  let response: globalThis.Response;
  try {
    response = await fetch(`${ENV.NOVAC_BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...init?.headers,
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    logger.error({ err: error, path }, "Could not reach Novac");
    return { ok: false, body: {} as Partial<T> as T & { status?: boolean } };
  }
  const body = (await response.json().catch(() => ({}))) as T & { status?: boolean };
  if (!response.ok || !body.status) {
    logger.warn({ path, status: response.status, body }, "Novac request failed");
  }
  return { ok: response.ok && Boolean(body.status), body };
};

export class PaymentService {
  static provider =
    ENV.PAYMENT_PROVIDER === "NOVAC" ? PaymentProvider.NOVAC : PaymentProvider.MOCK;

  /** Novac needs a unique 16-50 character reference per transaction */
  static generatePaymentReference(ticketReference: string) {
    return `${ticketReference}-${randomBytes(4).toString("hex").toUpperCase()}`;
  }

  /** Returns the URL the student opens to pay */
  static async initializePayment({
    paymentReference,
    amount,
    phone,
    name,
    destination,
  }: {
    paymentReference: string;
    amount: number;
    phone: string;
    name?: string | null;
    destination: string;
  }) {
    if (PaymentService.provider === PaymentProvider.MOCK) {
      return `${ENV.APP_URL}/api/v1/payments/mock/${paymentReference}`;
    }

    // Novac requires an email + first/last name; students are identified by phone on WhatsApp
    const [firstName = "OAU", ...rest] = (name ?? "").trim().split(/\s+/).filter(Boolean);
    const { ok, body } = await novacRequest<NovacInitiateResponse>(
      "/api/v1/initiate",
      ENV.NOVAC_PUBLIC_KEY!,
      {
        method: "POST",
        body: JSON.stringify({
          transactionReference: paymentReference,
          amount,
          currency: "NGN",
          redirectUrl: `${ENV.APP_URL}/api/v1/payments/novac/callback?reference=${paymentReference}`,
          checkoutCustomerData: {
            email: `${phone}@${ENV.PAYMENT_PLACEHOLDER_EMAIL_DOMAIN}`,
            firstName,
            lastName: rest.join(" ") || "Student",
            phoneNumber: phone,
          },
          checkoutCustomizationData: {
            checkoutModalTitle: "OAU Campus Transport",
            paymentDescription: `Bus ticket to ${destination}`,
          },
        }),
      }
    );

    appAssert(
      ok && body.data?.paymentRedirectUrl,
      BAD_GATEWAY,
      messages[MessageKey.PAYMENT_INIT_FAILED],
      MessageKey.PAYMENT_INIT_FAILED
    );
    return body.data.paymentRedirectUrl;
  }

  /**
   * Novac doesn't sign webhooks; it documents a fixed source IP.
   * We check the IP (enforced when NOVAC_ENFORCE_WEBHOOK_IP=true) and, more importantly,
   * never trust the webhook body: every webhook is re-verified with Novac's verify API.
   */
  static checkWebhookSource(ip: string | undefined) {
    const allowed = ENV.NOVAC_WEBHOOK_IPS.split(",").map((value) => value.trim());
    const normalizedIp = ip?.replace(/^::ffff:/, "");
    const known = Boolean(normalizedIp && allowed.includes(normalizedIp));

    if (!known) {
      logger.warn({ ip }, "Novac webhook from an unexpected IP");
    }
    appAssert(
      known || !ENV.NOVAC_ENFORCE_WEBHOOK_IP,
      FORBIDDEN,
      messages[MessageKey.PAYMENT_WEBHOOK_REJECTED],
      MessageKey.PAYMENT_WEBHOOK_REJECTED
    );
  }

  static async handleNovacWebhook(event: NovacWebhookEvent) {
    const status = event.data.status ?? event.notifyType;
    if (status !== "successful") return { ignored: true, status };

    return PaymentService.verifyNovacTransaction(event.data.transactionReference);
  }

  /** Server-side source of truth: ask Novac for the transaction, then confirm if it really succeeded */
  static async verifyNovacTransaction(paymentReference: string) {
    const { ok, body } = await novacRequest<NovacVerifyResponse>(
      `/api/v1/checkout/${encodeURIComponent(paymentReference)}/verify`,
      ENV.NOVAC_SECRET_KEY!
    );

    if (!ok || body.data?.status !== "successful") {
      return { confirmed: false, status: body.data?.status ?? "unknown" };
    }
    appAssert(
      body.data.transactionReference.toUpperCase() === paymentReference.toUpperCase(),
      BAD_REQUEST,
      messages[MessageKey.PAYMENT_NOT_SUCCESSFUL],
      MessageKey.PAYMENT_NOT_SUCCESSFUL
    );
    appAssert(
      !body.data.currency || body.data.currency === "NGN",
      BAD_REQUEST,
      messages[MessageKey.PAYMENT_AMOUNT_MISMATCH],
      MessageKey.PAYMENT_AMOUNT_MISMATCH
    );

    // compare `amount` (what we asked for), not `chargedAmount` (includes fees)
    const result = await PaymentService.confirmPayment(
      paymentReference,
      body.data.amount,
      body.data
    );
    return { confirmed: true, ...result };
  }

  /** Mock checkout accepts the payment reference or the ticket reference (handy for Postman / demos) */
  private static async findPaymentForMock(reference: string) {
    const payment = await prisma.payment.findFirst({
      where: { OR: [{ reference }, { ticket: { reference } }] },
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

  static async confirmMockPayment(reference: string) {
    appAssert(
      PaymentService.provider === PaymentProvider.MOCK,
      FORBIDDEN,
      messages[MessageKey.MOCK_PAYMENTS_DISABLED],
      MessageKey.MOCK_PAYMENTS_DISABLED
    );
    const payment = await PaymentService.findPaymentForMock(reference);
    return PaymentService.confirmPayment(payment.reference, undefined, { mock: true });
  }

  static async getMockCheckout(reference: string) {
    appAssert(
      PaymentService.provider === PaymentProvider.MOCK,
      FORBIDDEN,
      messages[MessageKey.MOCK_PAYMENTS_DISABLED],
      MessageKey.MOCK_PAYMENTS_DISABLED
    );
    return PaymentService.findPaymentForMock(reference);
  }

  /**
   * Idempotent: only the first confirmation for a reference flips PENDING -> SUCCESS
   * and issues the ticket. Repeated webhooks / callbacks are acknowledged and ignored.
   */
  static async confirmPayment(
    paymentReference: string,
    amountPaid: number | undefined,
    rawEvent: unknown
  ) {
    const payment = await prisma.payment.findUnique({
      where: { reference: paymentReference },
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

    if (amountPaid !== undefined) {
      appAssert(
        amountPaid >= payment.amount,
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
}
