import { prisma } from "../../../config/db/index.js";
import { CONFLICT, NOT_FOUND } from "../../../constants/http.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import {
  BusStatus,
  DispatchStatus,
  QueueStatus,
  TicketStatus,
} from "../../../generated/prisma/client.js";
import { emitToAdmins, emitToAll } from "../../../realtime/socket.js";
import { SocketEvent } from "../../../realtime/events.js";
import appAssert from "../../../utils/appAssert.js";
import { distanceInMeters, etaMinutes } from "../../../utils/geo.js";
import { DispatchService } from "../../dispatch/dispatch.service.js";
import { NotificationService } from "../../notification/notification.service.js";
import { ScanTicketInput, UpdateLocationInput } from "./trip.schema.js";

const ARRIVAL_RADIUS_METERS = 75;

const assertState = (condition: boolean) =>
  appAssert(
    condition,
    CONFLICT,
    messages[MessageKey.INVALID_BUS_STATE],
    MessageKey.INVALID_BUS_STATE
  );

export class TripService {
  static async getDriverBus(userId: string) {
    const bus = await prisma.bus.findUnique({
      where: { driverId: userId },
      include: { currentStop: true },
    });
    appAssert(
      bus,
      NOT_FOUND,
      messages[MessageKey.DRIVER_HAS_NO_BUS],
      MessageKey.DRIVER_HAS_NO_BUS
    );
    return bus;
  }

  private static async getAssignedPhones(busId: string) {
    const entries = await prisma.queueEntry.findMany({
      where: { busId, status: QueueStatus.ASSIGNED },
      include: { student: { select: { phone: true } } },
    });
    return entries.map((entry) => entry.student.phone);
  }

  private static broadcastBus(bus: {
    id: string;
    label: string;
    status: BusStatus;
    latitude: number | null;
    longitude: number | null;
    capacity: number;
    passengerCount: number;
  }) {
    emitToAll(SocketEvent.BUS_UPDATED, {
      busId: bus.id,
      label: bus.label,
      status: bus.status,
      latitude: bus.latitude,
      longitude: bus.longitude,
      seatsLeft: bus.capacity - bus.passengerCount,
    });
  }

  static async getAssignment(userId: string) {
    const bus = await TripService.getDriverBus(userId);

    const [dispatch, passengersToPickUp, waitingAtStop] = await Promise.all([
      prisma.dispatch.findFirst({
        where: { busId: bus.id, status: DispatchStatus.ACTIVE },
        orderBy: { createdAt: "desc" },
      }),
      prisma.queueEntry.findMany({
        where: { busId: bus.id, status: QueueStatus.ASSIGNED },
        orderBy: { joinedAt: "asc" },
        select: {
          ticket: { select: { reference: true } },
          destinationStop: { select: { name: true } },
          student: { select: { name: true } },
        },
      }),
      bus.currentStopId
        ? prisma.queueEntry.count({
            where: {
              stopId: bus.currentStopId,
              status: { in: [QueueStatus.WAITING, QueueStatus.ASSIGNED] },
            },
          })
        : Promise.resolve(0),
    ]);

    const eta =
      bus.currentStop && bus.latitude !== null && bus.longitude !== null
        ? etaMinutes(
            distanceInMeters(
              { latitude: bus.latitude, longitude: bus.longitude },
              bus.currentStop
            )
          )
        : null;

    return {
      bus: {
        id: bus.id,
        label: bus.label,
        plateNumber: bus.plateNumber,
        status: bus.status,
        capacity: bus.capacity,
        passengerCount: bus.passengerCount,
        seatsLeft: bus.capacity - bus.passengerCount,
        latitude: bus.latitude,
        longitude: bus.longitude,
      },
      pickupStop: bus.currentStop,
      dispatchId: dispatch?.id ?? null,
      etaMinutes: eta,
      waitingAtStop,
      passengersToPickUp: passengersToPickUp.map((entry) => ({
        ticketReference: entry.ticket.reference,
        destination: entry.destinationStop.name,
        name: entry.student.name,
      })),
    };
  }

  /** Called every few seconds by the driver web app with the phone's GPS position */
  static async updateLocation(userId: string, data: UpdateLocationInput) {
    const current = await TripService.getDriverBus(userId);

    const bus = await prisma.bus.update({
      where: { id: current.id },
      data: {
        latitude: data.latitude,
        longitude: data.longitude,
        lastLocationAt: new Date(),
        // first movement after assignment means the bus is on its way
        ...(current.status === BusStatus.ASSIGNED && { status: BusStatus.EN_ROUTE }),
      },
      include: { currentStop: true },
    });

    TripService.broadcastBus(bus);

    const distanceToStop = bus.currentStop
      ? distanceInMeters(data, bus.currentStop)
      : null;

    if (
      bus.status === BusStatus.EN_ROUTE &&
      distanceToStop !== null &&
      distanceToStop <= ARRIVAL_RADIUS_METERS
    ) {
      await TripService.markArrived(userId);
    }

    return {
      status: bus.status,
      distanceToStopMeters: distanceToStop === null ? null : Math.round(distanceToStop),
      etaMinutes: distanceToStop === null ? null : etaMinutes(distanceToStop),
    };
  }

  static async markArrived(userId: string) {
    const bus = await TripService.getDriverBus(userId);

    const updated = await prisma.bus.updateMany({
      where: { id: bus.id, status: { in: [BusStatus.ASSIGNED, BusStatus.EN_ROUTE] } },
      data: { status: BusStatus.BOARDING },
    });
    assertState(updated.count === 1);

    await prisma.dispatch.updateMany({
      where: { busId: bus.id, status: DispatchStatus.ACTIVE },
      data: { arrivedAt: new Date() },
    });

    NotificationService.notifyMany(
      await TripService.getAssignedPhones(bus.id),
      `📍 ${bus.label} has arrived at ${bus.currentStop?.name ?? "your stop"} and is ready for boarding. Show your QR ticket to the driver.`
    );
    TripService.broadcastBus({ ...bus, status: BusStatus.BOARDING });
    emitToAdmins(SocketEvent.DISPATCH_UPDATED, { busId: bus.id, status: BusStatus.BOARDING });

    return { status: BusStatus.BOARDING };
  }

  /**
   * Boarding check, all-or-nothing:
   *  ticket exists -> paid -> not expired -> not used -> bus has a free seat.
   * The ticket is claimed with a conditional update so the same QR can never board twice,
   * even if two phones scan it at the same moment.
   */
  static async scanTicket(userId: string, data: ScanTicketInput) {
    const bus = await TripService.getDriverBus(userId);
    assertState(bus.status === BusStatus.BOARDING);

    const result = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { reference: data.reference },
        include: {
          destinationStop: { select: { name: true } },
          student: { select: { phone: true, name: true } },
        },
      });

      appAssert(
        ticket,
        NOT_FOUND,
        messages[MessageKey.TICKET_NOT_FOUND],
        MessageKey.TICKET_NOT_FOUND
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
        ticket.status === TicketStatus.EXPIRED
          ? messages[MessageKey.TICKET_EXPIRED]
          : messages[MessageKey.TICKET_NOT_PAID],
        ticket.status === TicketStatus.EXPIRED
          ? MessageKey.TICKET_EXPIRED
          : MessageKey.TICKET_NOT_PAID
      );
      appAssert(
        ticket.expiresAt > new Date(),
        CONFLICT,
        messages[MessageKey.TICKET_EXPIRED],
        MessageKey.TICKET_EXPIRED
      );

      const claimed = await tx.ticket.updateMany({
        where: { id: ticket.id, status: TicketStatus.PAID },
        data: { status: TicketStatus.USED, usedAt: new Date(), boardedBusId: bus.id },
      });
      appAssert(
        claimed.count === 1,
        CONFLICT,
        messages[MessageKey.TICKET_ALREADY_USED],
        MessageKey.TICKET_ALREADY_USED
      );

      const seat = await tx.bus.updateMany({
        where: { id: bus.id, passengerCount: { lt: tx.bus.fields.capacity } },
        data: { passengerCount: { increment: 1 } },
      });
      // throwing here rolls back the ticket claim too
      appAssert(
        seat.count === 1,
        CONFLICT,
        messages[MessageKey.BUS_FULL],
        MessageKey.BUS_FULL
      );

      await tx.queueEntry.updateMany({
        where: {
          ticketId: ticket.id,
          status: { in: [QueueStatus.WAITING, QueueStatus.ASSIGNED] },
        },
        data: { status: QueueStatus.BOARDED, boardedAt: new Date(), busId: bus.id },
      });

      const updatedBus = await tx.bus.findUniqueOrThrow({ where: { id: bus.id } });
      return { ticket, updatedBus };
    });

    const { ticket, updatedBus } = result;

    void NotificationService.notifyStudentText(
      ticket.student.phone,
      `✅ Ticket ${ticket.reference} scanned on ${bus.label}. Have a safe trip to ${ticket.destinationStop.name}!`
    );
    emitToAdmins(SocketEvent.TICKET_SCANNED, {
      reference: ticket.reference,
      busId: bus.id,
      busLabel: bus.label,
      passengerCount: updatedBus.passengerCount,
    });
    TripService.broadcastBus(updatedBus);
    void DispatchService.publishDemand();

    return {
      accepted: true,
      ticket: {
        reference: ticket.reference,
        destination: ticket.destinationStop.name,
        studentName: ticket.student.name,
      },
      passengerCount: updatedBus.passengerCount,
      seatsLeft: updatedBus.capacity - updatedBus.passengerCount,
    };
  }

  static async depart(userId: string) {
    const bus = await TripService.getDriverBus(userId);

    // students who were assigned but didn't board go back to waiting
    const missedPhones = await TripService.getAssignedPhones(bus.id);

    await prisma.$transaction(async (tx) => {
      const updated = await tx.bus.updateMany({
        where: { id: bus.id, status: BusStatus.BOARDING },
        data: { status: BusStatus.ON_TRIP },
      });
      assertState(updated.count === 1);

      await tx.dispatch.updateMany({
        where: { busId: bus.id, status: DispatchStatus.ACTIVE },
        data: { status: DispatchStatus.COMPLETED, completedAt: new Date() },
      });
      await tx.queueEntry.updateMany({
        where: { busId: bus.id, status: QueueStatus.ASSIGNED },
        data: { status: QueueStatus.WAITING, busId: null, assignedAt: null },
      });
    });

    NotificationService.notifyMany(
      missedPhones,
      `${bus.label} has left ${bus.currentStop?.name ?? "the stop"}. You are still in the queue and will be assigned to the next bus.`
    );
    TripService.broadcastBus({ ...bus, status: BusStatus.ON_TRIP });
    emitToAdmins(SocketEvent.DISPATCH_UPDATED, { busId: bus.id, status: BusStatus.ON_TRIP });
    void DispatchService.publishDemand();

    return { status: BusStatus.ON_TRIP, passengerCount: bus.passengerCount };
  }

  /** Driver dropped everyone off: bus becomes available for the next dispatch */
  static async completeTrip(userId: string) {
    const bus = await TripService.getDriverBus(userId);

    const updated = await prisma.bus.updateMany({
      where: { id: bus.id, status: BusStatus.ON_TRIP },
      data: { status: BusStatus.IDLE, passengerCount: 0, currentStopId: null },
    });
    assertState(updated.count === 1);

    TripService.broadcastBus({ ...bus, status: BusStatus.IDLE, passengerCount: 0 });
    void DispatchService.publishDemand();

    return { status: BusStatus.IDLE };
  }
}
