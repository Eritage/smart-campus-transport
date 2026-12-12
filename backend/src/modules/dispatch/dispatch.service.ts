import { prisma } from "../../config/db/index.js";
import logger from "../../config/logger.js";
import { CONFLICT, NOT_FOUND } from "../../constants/http.js";
import { MessageKey } from "../../constants/messageKeys.js";
import { messages } from "../../constants/messages.en.js";
import {
  BusStatus,
  DispatchStatus,
  QueueStatus,
  StopType,
  TicketStatus,
  TravelPeriod,
} from "../../generated/prisma/client.js";
import { emitToAdmins, emitToAll, emitToBus } from "../../realtime/socket.js";
import { SocketEvent } from "../../realtime/events.js";
import appAssert from "../../utils/appAssert.js";
import { campusMinutesNow } from "../../utils/date.js";
import { distanceInMeters, etaMinutes } from "../../utils/geo.js";
import { SettingsService } from "../admin/settings/settings.service.js";
import { NotificationService } from "../notification/notification.service.js";
import { CreateDispatchInput } from "./dispatch.schema.js";

const PEAK_DIRECTION_WEIGHT = 1.5;

export type StopDemand = Awaited<ReturnType<typeof DispatchService.getDemand>>[number];

export class DispatchService {
  /** Students waiting per stop, split by where they want to go */
  static async getDemand() {
    const [stops, grouped, assignedGrouped, activeDispatches] = await Promise.all([
      prisma.busStop.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.queueEntry.groupBy({
        by: ["stopId", "destinationStopId"],
        where: { status: QueueStatus.WAITING },
        _count: { _all: true },
      }),
      prisma.queueEntry.groupBy({
        by: ["stopId"],
        where: { status: QueueStatus.ASSIGNED },
        _count: { _all: true },
      }),
      prisma.dispatch.findMany({
        where: { status: DispatchStatus.ACTIVE },
        include: { bus: { select: { id: true, label: true, status: true } } },
      }),
    ]);

    const stopNames = new Map(stops.map((stop) => [stop.id, stop]));

    return stops.map((stop) => {
      const byDestination = grouped
        .filter((row) => row.stopId === stop.id)
        .map((row) => ({
          destinationStopId: row.destinationStopId,
          destinationName: stopNames.get(row.destinationStopId)?.name ?? "Unknown",
          destinationType: stopNames.get(row.destinationStopId)?.type ?? StopType.CAMPUS,
          count: row._count._all,
        }))
        .sort((a, b) => b.count - a.count);

      const dispatch = activeDispatches.find((d) => d.stopId === stop.id);

      return {
        stop: {
          id: stop.id,
          name: stop.name,
          code: stop.code,
          type: stop.type,
          latitude: stop.latitude,
          longitude: stop.longitude,
        },
        // waiting = not yet assigned to a bus (drives recommendations)
        waiting: byDestination.reduce((sum, row) => sum + row.count, 0),
        // assigned = a bus is on its way for them but they haven't boarded yet
        assigned: assignedGrouped.find((row) => row.stopId === stop.id)?._count._all ?? 0,
        byDestination,
        activeDispatch: dispatch
          ? { id: dispatch.id, bus: dispatch.bus, createdAt: dispatch.createdAt }
          : null,
      };
    });
  }

  /**
   * Recommendation rule (v1, human-approved):
   *  1. A stop needs a bus when waiting >= threshold and no bus is already heading there.
   *  2. Stops are ranked by waiting x period weight (gate stops in the morning peak,
   *     gate-bound demand in the evening peak get a 1.5x boost).
   *  3. For each stop, suggest the nearest IDLE bus that has a driver and free seats.
   */
  static async getRecommendations(demand?: StopDemand[]) {
    const settings = await SettingsService.getSettings();
    const period = SettingsService.getCurrentPeriod(settings);
    const stopsDemand = demand ?? (await DispatchService.getDemand());

    const idleBuses = await prisma.bus.findMany({
      where: { status: BusStatus.IDLE, isActive: true, driverId: { not: null } },
      select: {
        id: true,
        label: true,
        capacity: true,
        passengerCount: true,
        latitude: true,
        longitude: true,
      },
    });

    const weightFor = (row: StopDemand) => {
      if (period === TravelPeriod.MORNING_PEAK && row.stop.type === StopType.GATE) {
        return PEAK_DIRECTION_WEIGHT;
      }
      const topDestination = row.byDestination[0];
      if (
        period === TravelPeriod.EVENING_PEAK &&
        topDestination?.destinationType === StopType.GATE
      ) {
        return PEAK_DIRECTION_WEIGHT;
      }
      return 1;
    };

    const recommendations = stopsDemand
      .filter((row) => row.waiting >= settings.demandThreshold && !row.activeDispatch)
      .map((row) => {
        const candidates = idleBuses
          .filter((bus) => bus.capacity - bus.passengerCount > 0)
          .map((bus) => {
            const distance =
              bus.latitude !== null && bus.longitude !== null
                ? distanceInMeters(
                    { latitude: bus.latitude, longitude: bus.longitude },
                    row.stop
                  )
                : null;
            return {
              busId: bus.id,
              label: bus.label,
              seatsLeft: bus.capacity - bus.passengerCount,
              distanceMeters: distance === null ? null : Math.round(distance),
              etaMinutes: distance === null ? null : etaMinutes(distance),
            };
          })
          .sort(
            (a, b) =>
              (a.distanceMeters ?? Number.MAX_SAFE_INTEGER) -
              (b.distanceMeters ?? Number.MAX_SAFE_INTEGER)
          );

        return {
          stop: row.stop,
          waiting: row.waiting,
          mainDestination: row.byDestination[0]?.destinationName ?? null,
          priorityScore: Math.round(row.waiting * weightFor(row) * 10) / 10,
          recommendedBus: candidates[0] ?? null,
          alternatives: candidates.slice(1, 4),
        };
      })
      .sort((a, b) => b.priorityScore - a.priorityScore);

    return { period, threshold: settings.demandThreshold, recommendations };
  }

  /** Recomputes demand and pushes it to the coordinator dashboard */
  static async publishDemand() {
    try {
      const demand = await DispatchService.getDemand();
      const { recommendations, period, threshold } =
        await DispatchService.getRecommendations(demand);
      emitToAdmins(SocketEvent.DEMAND_UPDATED, { demand, period, threshold });
      if (recommendations.length > 0) {
        emitToAdmins(SocketEvent.DEMAND_ALERT, { recommendations });
      }
    } catch (error) {
      logger.error({ err: error }, "Failed to publish demand");
    }
  }

  static async createDispatch(approvedById: string, data: CreateDispatchInput) {
    const stop = await prisma.busStop.findUnique({ where: { id: data.stopId } });
    appAssert(
      stop && stop.isActive,
      NOT_FOUND,
      messages[MessageKey.STOP_NOT_FOUND],
      MessageKey.STOP_NOT_FOUND
    );

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.dispatch.findFirst({
        where: { stopId: stop.id, status: DispatchStatus.ACTIVE },
      });
      appAssert(
        !existing,
        CONFLICT,
        messages[MessageKey.STOP_ALREADY_HAS_BUS],
        MessageKey.STOP_ALREADY_HAS_BUS
      );

      // only an idle bus can be claimed; updateMany makes this safe against double-clicks
      const claimed = await tx.bus.updateMany({
        where: {
          id: data.busId,
          status: BusStatus.IDLE,
          isActive: true,
          driverId: { not: null },
        },
        data: { status: BusStatus.ASSIGNED, currentStopId: stop.id },
      });
      appAssert(
        claimed.count === 1,
        CONFLICT,
        messages[MessageKey.BUS_NOT_AVAILABLE],
        MessageKey.BUS_NOT_AVAILABLE
      );

      const bus = await tx.bus.findUniqueOrThrow({ where: { id: data.busId } });
      const seatsLeft = bus.capacity - bus.passengerCount;

      // assign the longest-waiting students first, up to the free seats
      const waiting = await tx.queueEntry.findMany({
        where: { stopId: stop.id, status: QueueStatus.WAITING },
        orderBy: { joinedAt: "asc" },
        take: seatsLeft,
        include: { student: { select: { phone: true } } },
      });
      const waitingCount = await tx.queueEntry.count({
        where: { stopId: stop.id, status: QueueStatus.WAITING },
      });

      await tx.queueEntry.updateMany({
        where: { id: { in: waiting.map((entry) => entry.id) } },
        data: {
          status: QueueStatus.ASSIGNED,
          busId: bus.id,
          assignedAt: new Date(),
        },
      });

      const dispatch = await tx.dispatch.create({
        data: {
          busId: bus.id,
          stopId: stop.id,
          approvedById,
          waitingCount,
        },
        include: {
          bus: { select: { id: true, label: true, latitude: true, longitude: true } },
          stop: true,
        },
      });

      return { dispatch, assignedPhones: waiting.map((entry) => entry.student.phone) };
    });

    const { dispatch, assignedPhones } = result;
    const eta =
      dispatch.bus.latitude !== null && dispatch.bus.longitude !== null
        ? etaMinutes(
            distanceInMeters(
              { latitude: dispatch.bus.latitude, longitude: dispatch.bus.longitude },
              dispatch.stop
            )
          )
        : null;

    NotificationService.notifyMany(
      assignedPhones,
      `🚌 ${dispatch.bus.label} has been assigned to pick you up at ${dispatch.stop.name}.` +
        (eta ? ` ETA about ${eta} min.` : "") +
        ` Keep your QR ticket ready.`
    );
    emitToBus(dispatch.busId, SocketEvent.ASSIGNMENT_UPDATED, { dispatchId: dispatch.id });
    emitToAdmins(SocketEvent.DISPATCH_CREATED, dispatch);
    emitToAll(SocketEvent.BUS_UPDATED, { busId: dispatch.busId });
    void DispatchService.publishDemand();

    return { dispatch, studentsAssigned: assignedPhones.length, etaMinutes: eta };
  }

  static async cancelDispatch(dispatchId: string) {
    const dispatch = await prisma.dispatch.findUnique({
      where: { id: dispatchId },
      include: { stop: true, bus: true },
    });
    appAssert(
      dispatch && dispatch.status === DispatchStatus.ACTIVE,
      NOT_FOUND,
      messages[MessageKey.DISPATCH_NOT_FOUND],
      MessageKey.DISPATCH_NOT_FOUND
    );

    const affected = await prisma.queueEntry.findMany({
      where: { busId: dispatch.busId, status: QueueStatus.ASSIGNED },
      include: { student: { select: { phone: true } } },
    });

    await prisma.$transaction([
      prisma.dispatch.update({
        where: { id: dispatch.id },
        data: { status: DispatchStatus.CANCELLED, completedAt: new Date() },
      }),
      prisma.bus.update({
        where: { id: dispatch.busId },
        data: { status: BusStatus.IDLE, currentStopId: null },
      }),
      prisma.queueEntry.updateMany({
        where: { busId: dispatch.busId, status: QueueStatus.ASSIGNED },
        data: { status: QueueStatus.WAITING, busId: null, assignedAt: null },
      }),
    ]);

    NotificationService.notifyMany(
      affected.map((entry) => entry.student.phone),
      `The bus coming to ${dispatch.stop.name} was reassigned. You are still in the queue and we'll send another bus.`
    );
    emitToBus(dispatch.busId, SocketEvent.ASSIGNMENT_UPDATED, { dispatchId: dispatch.id });
    emitToAdmins(SocketEvent.DISPATCH_UPDATED, { id: dispatch.id, status: DispatchStatus.CANCELLED });
    emitToAll(SocketEvent.BUS_UPDATED, { busId: dispatch.busId });
    void DispatchService.publishDemand();
  }

  static async getActiveDispatches() {
    return prisma.dispatch.findMany({
      where: { status: DispatchStatus.ACTIVE },
      include: {
        bus: { select: { id: true, label: true, status: true, passengerCount: true, capacity: true } },
        stop: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /** Everything the coordinator dashboard needs in one call */
  static async getDashboard() {
    const startOfCampusDay = new Date(Date.now() - campusMinutesNow() * 60 * 1000);
    startOfCampusDay.setSeconds(0, 0);

    const [demand, buses, ticketsSold, revenue, boarded, activeDispatches] =
      await Promise.all([
        DispatchService.getDemand(),
        prisma.bus.findMany({
          where: { isActive: true },
          include: {
            driver: { select: { id: true, fullName: true } },
            currentStop: { select: { id: true, name: true } },
          },
          orderBy: { label: "asc" },
        }),
        prisma.ticket.count({
          where: {
            paidAt: { gte: startOfCampusDay },
            status: { in: [TicketStatus.PAID, TicketStatus.USED, TicketStatus.EXPIRED] },
          },
        }),
        prisma.ticket.aggregate({
          _sum: { fare: true },
          where: {
            paidAt: { gte: startOfCampusDay },
            status: { in: [TicketStatus.PAID, TicketStatus.USED, TicketStatus.EXPIRED] },
          },
        }),
        prisma.ticket.count({ where: { usedAt: { gte: startOfCampusDay } } }),
        DispatchService.getActiveDispatches(),
      ]);

    const { recommendations, period, threshold } =
      await DispatchService.getRecommendations(demand);

    return {
      stats: {
        ticketsSoldToday: ticketsSold,
        revenueToday: revenue._sum.fare ?? 0,
        boardedToday: boarded,
        waitingNow: demand.reduce((sum, row) => sum + row.waiting + row.assigned, 0),
        busesAvailable: buses.filter((bus) => bus.status === BusStatus.IDLE).length,
      },
      period,
      threshold,
      demand,
      recommendations,
      activeDispatches,
      buses,
    };
  }
}
