import QRCode from "qrcode";
import { prisma } from "../../../config/db/index.js";
import { CONFLICT, NOT_FOUND } from "../../../constants/http.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { QueueStatus, TicketStatus } from "../../../generated/prisma/client.js";
import appAssert from "../../../utils/appAssert.js";
import { hoursFromNow } from "../../../utils/date.js";
import { generateTicketReference, normalizePhone } from "../../../utils/string.js";
import { SettingsService } from "../../admin/settings/settings.service.js";
import { StopService } from "../../transport/stop/stop.service.js";
import { PaymentService } from "../../payment/payment.service.js";
import { CreateTicketInput } from "./ticket.schema.js";

export const ticketInclude = {
  destinationStop: { select: { id: true, name: true, code: true } },
  payment: { select: { status: true, provider: true, paidAt: true } },
  queueEntry: {
    select: {
      status: true,
      stop: { select: { id: true, name: true } },
      bus: { select: { id: true, label: true } },
    },
  },
} as const;

export class TicketService {
  static async findOrCreateStudent(phone: string, name?: string) {
    const normalizedPhone = normalizePhone(phone);
    return prisma.student.upsert({
      where: { phone: normalizedPhone },
      update: name ? { name } : {},
      create: { phone: normalizedPhone, name },
    });
  }

  static async createTicket(data: CreateTicketInput) {
    const student = await TicketService.findOrCreateStudent(data.phone, data.name);
    const destination = await StopService.getStopById(data.destinationStopId);
    const settings = await SettingsService.getSettings();
    const reference = generateTicketReference();
    const paymentReference = PaymentService.generatePaymentReference(reference);

    const ticket = await prisma.ticket.create({
      data: {
        reference,
        fare: destination.fare,
        expiresAt: hoursFromNow(settings.ticketValidityHours),
        student: { connect: { id: student.id } },
        destinationStop: { connect: { id: destination.id } },
        payment: {
          create: {
            amount: destination.fare,
            provider: PaymentService.provider,
            reference: paymentReference, // unique per attempt; idempotency key for webhooks
          },
        },
      },
      include: ticketInclude,
    });

    const checkoutUrl = await PaymentService.initializePayment({
      paymentReference,
      amount: destination.fare,
      phone: student.phone,
      name: student.name,
      destination: destination.name,
    });

    return { ticket, checkoutUrl };
  }

  /** Marks a paid ticket as expired once its validity window has passed */
  static async expireIfNeeded<T extends { id: string; status: TicketStatus; expiresAt: Date }>(
    ticket: T
  ): Promise<T> {
    if (ticket.status === TicketStatus.PAID && ticket.expiresAt < new Date()) {
      await prisma.$transaction([
        prisma.ticket.update({
          where: { id: ticket.id },
          data: { status: TicketStatus.EXPIRED },
        }),
        prisma.queueEntry.updateMany({
          where: {
            ticketId: ticket.id,
            status: { in: [QueueStatus.WAITING, QueueStatus.ASSIGNED] },
          },
          data: { status: QueueStatus.LEFT, leftAt: new Date() },
        }),
      ]);
      return { ...ticket, status: TicketStatus.EXPIRED };
    }
    return ticket;
  }

  static async getTicketByReference(reference: string) {
    const ticket = await prisma.ticket.findUnique({
      where: { reference },
      include: ticketInclude,
    });

    appAssert(
      ticket,
      NOT_FOUND,
      messages[MessageKey.TICKET_NOT_FOUND],
      MessageKey.TICKET_NOT_FOUND
    );
    return TicketService.expireIfNeeded(ticket);
  }

  static async getStudentTickets(phone: string, take = 10) {
    const student = await prisma.student.findUnique({
      where: { phone: normalizePhone(phone) },
    });

    appAssert(
      student,
      NOT_FOUND,
      messages[MessageKey.STUDENT_NOT_FOUND],
      MessageKey.STUDENT_NOT_FOUND
    );

    const tickets = await prisma.ticket.findMany({
      where: { studentId: student.id },
      include: ticketInclude,
      orderBy: { createdAt: "desc" },
      take,
    });
    return Promise.all(tickets.map((ticket) => TicketService.expireIfNeeded(ticket)));
  }

  /** Newest paid, unexpired ticket that is not already waiting in a queue */
  static async getUsableTicket(studentId: string) {
    const tickets = await prisma.ticket.findMany({
      where: { studentId, status: TicketStatus.PAID },
      include: ticketInclude,
      orderBy: { createdAt: "desc" },
    });

    for (const ticket of tickets) {
      const fresh = await TicketService.expireIfNeeded(ticket);
      const queued =
        fresh.queueEntry &&
        (fresh.queueEntry.status === QueueStatus.WAITING ||
          fresh.queueEntry.status === QueueStatus.ASSIGNED);
      if (fresh.status === TicketStatus.PAID && !queued) return fresh;
    }
    return null;
  }

  static async getTicketQrPng(reference: string) {
    const ticket = await TicketService.getTicketByReference(reference);

    appAssert(
      ticket.status === TicketStatus.PAID || ticket.status === TicketStatus.USED,
      CONFLICT,
      messages[MessageKey.TICKET_NOT_PAID],
      MessageKey.TICKET_NOT_PAID
    );

    // The QR only carries the reference; validity is always checked server-side at scan time
    return QRCode.toBuffer(ticket.reference, { width: 512, margin: 2 });
  }
}
