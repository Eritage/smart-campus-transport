import { prisma } from "../../../config/db/index.js";
import {
  BAD_REQUEST,
  CONFLICT,
  FORBIDDEN,
  NOT_FOUND,
} from "../../../constants/http.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { QueueStatus, TicketStatus } from "../../../generated/prisma/client.js";
import appAssert from "../../../utils/appAssert.js";
import { distanceInMeters, etaMinutes } from "../../../utils/geo.js";
import { normalizePhone } from "../../../utils/string.js";
import { DispatchService } from "../../dispatch/dispatch.service.js";
import { StopService } from "../../transport/stop/stop.service.js";
import { TicketService } from "../ticket/ticket.service.js";
import { JoinQueueInput, LeaveQueueInput } from "./queue.schema.js";

const ACTIVE_STATUSES: QueueStatus[] = [QueueStatus.WAITING, QueueStatus.ASSIGNED];

export class QueueService {
  private static async getOwnedTicket(phone: string, ticketReference: string) {
    const ticket = await TicketService.getTicketByReference(ticketReference);
    const student = await prisma.student.findUnique({
      where: { phone: normalizePhone(phone) },
    });

    appAssert(
      student,
      NOT_FOUND,
      messages[MessageKey.STUDENT_NOT_FOUND],
      MessageKey.STUDENT_NOT_FOUND
    );
    const owned = await prisma.ticket.findFirst({
      where: { id: ticket.id, studentId: student.id },
      select: { id: true },
    });
    appAssert(
      owned,
      FORBIDDEN,
      messages[MessageKey.AUTH_FORBIDDEN],
      MessageKey.AUTH_FORBIDDEN
    );
    return { ticket, student };
  }

  static async joinQueue(data: JoinQueueInput) {
    const { ticket, student } = await QueueService.getOwnedTicket(
      data.phone,
      data.ticketReference
    );

    appAssert(
      ticket.status !== TicketStatus.EXPIRED,
      CONFLICT,
      messages[MessageKey.TICKET_EXPIRED],
      MessageKey.TICKET_EXPIRED
    );
    appAssert(
      ticket.status !== TicketStatus.USED,
      CONFLICT,
      messages[MessageKey.TICKET_ALREADY_USED],
      MessageKey.TICKET_ALREADY_USED
    );
    appAssert(
      ticket.status === TicketStatus.PAID,
      CONFLICT,
      messages[MessageKey.TICKET_NOT_PAID],
      MessageKey.TICKET_NOT_PAID
    );

    const stop = await StopService.getStopById(data.stopId);
    appAssert(
      stop.id !== ticket.destinationStop.id,
      BAD_REQUEST,
      messages[MessageKey.SAME_STOP_AND_DESTINATION],
      MessageKey.SAME_STOP_AND_DESTINATION
    );

    const existing = await prisma.queueEntry.findUnique({
      where: { ticketId: ticket.id },
    });
    appAssert(
      !existing || !ACTIVE_STATUSES.includes(existing.status),
      CONFLICT,
      messages[MessageKey.ALREADY_IN_QUEUE],
      MessageKey.ALREADY_IN_QUEUE
    );

    const entryData = {
      status: QueueStatus.WAITING,
      stopId: stop.id,
      destinationStopId: ticket.destinationStop.id,
      joinedAt: new Date(),
      busId: null,
      assignedAt: null,
      leftAt: null,
    };

    // a ticket has at most one queue entry; re-joining after leaving reuses it
    await prisma.queueEntry.upsert({
      where: { ticketId: ticket.id },
      update: entryData,
      create: { ...entryData, ticketId: ticket.id, studentId: student.id },
    });

    void DispatchService.publishDemand();
    return QueueService.getQueueStatus(ticket.reference);
  }

  static async getQueueStatus(ticketReference: string) {
    const entry = await prisma.queueEntry.findFirst({
      where: { ticket: { reference: ticketReference } },
      include: {
        stop: true,
        destinationStop: { select: { id: true, name: true } },
        bus: true,
      },
    });

    appAssert(
      entry,
      NOT_FOUND,
      messages[MessageKey.QUEUE_ENTRY_NOT_FOUND],
      MessageKey.QUEUE_ENTRY_NOT_FOUND
    );

    const [ahead, waitingAtStop] = await Promise.all([
      prisma.queueEntry.count({
        where: {
          stopId: entry.stopId,
          status: { in: ACTIVE_STATUSES },
          joinedAt: { lt: entry.joinedAt },
        },
      }),
      prisma.queueEntry.count({
        where: { stopId: entry.stopId, status: { in: ACTIVE_STATUSES } },
      }),
    ]);

    const bus =
      entry.bus && entry.status === QueueStatus.ASSIGNED
        ? {
            id: entry.bus.id,
            label: entry.bus.label,
            status: entry.bus.status,
            seatsLeft: entry.bus.capacity - entry.bus.passengerCount,
            latitude: entry.bus.latitude,
            longitude: entry.bus.longitude,
            etaMinutes:
              entry.bus.latitude !== null && entry.bus.longitude !== null
                ? etaMinutes(
                    distanceInMeters(
                      { latitude: entry.bus.latitude, longitude: entry.bus.longitude },
                      entry.stop
                    )
                  )
                : null,
          }
        : null;

    return {
      ticketReference,
      status: entry.status,
      position: ACTIVE_STATUSES.includes(entry.status) ? ahead + 1 : null,
      waitingAtStop,
      joinedAt: entry.joinedAt,
      stop: { id: entry.stop.id, name: entry.stop.name },
      destination: entry.destinationStop,
      bus,
    };
  }

  /** Active queue entry for a student (used by the WhatsApp bot) */
  static async getActiveEntryForStudent(studentId: string) {
    return prisma.queueEntry.findFirst({
      where: { studentId, status: { in: ACTIVE_STATUSES } },
      include: { ticket: { select: { reference: true } } },
      orderBy: { joinedAt: "desc" },
    });
  }

  static async leaveQueue(data: LeaveQueueInput) {
    const { ticket } = await QueueService.getOwnedTicket(
      data.phone,
      data.ticketReference
    );

    const updated = await prisma.queueEntry.updateMany({
      where: { ticketId: ticket.id, status: { in: ACTIVE_STATUSES } },
      data: { status: QueueStatus.LEFT, leftAt: new Date(), busId: null },
    });
    appAssert(
      updated.count > 0,
      NOT_FOUND,
      messages[MessageKey.QUEUE_ENTRY_NOT_FOUND],
      MessageKey.QUEUE_ENTRY_NOT_FOUND
    );

    void DispatchService.publishDemand();
  }
}
