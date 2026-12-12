import { prisma } from "../../../config/db/index.js";
import { CONFLICT, NOT_FOUND } from "../../../constants/http.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { UserRole } from "../../../generated/prisma/client.js";
import appAssert from "../../../utils/appAssert.js";
import { CreateBusInput, UpdateBusInput } from "./bus.schema.js";

export const busWithRelations = {
  driver: { select: { id: true, fullName: true, phone: true } },
  currentStop: { select: { id: true, name: true, code: true } },
} as const;

export class BusService {
  private static async assertDriverAvailable(driverId: string, busId?: string) {
    const driver = await prisma.user.findUnique({
      where: { id: driverId },
      include: { bus: true },
    });

    appAssert(
      driver && driver.role === UserRole.DRIVER,
      NOT_FOUND,
      messages[MessageKey.DRIVER_NOT_FOUND],
      MessageKey.DRIVER_NOT_FOUND
    );
    appAssert(
      !driver.bus || driver.bus.id === busId,
      CONFLICT,
      messages[MessageKey.DRIVER_ALREADY_ASSIGNED],
      MessageKey.DRIVER_ALREADY_ASSIGNED
    );
  }

  static async createBus(data: CreateBusInput) {
    if (data.driverId) await BusService.assertDriverAvailable(data.driverId);

    return prisma.bus.create({ data, include: busWithRelations });
  }

  static async updateBus(busId: string, data: UpdateBusInput) {
    const bus = await prisma.bus.findUnique({ where: { id: busId } });
    appAssert(
      bus,
      NOT_FOUND,
      messages[MessageKey.BUS_NOT_FOUND],
      MessageKey.BUS_NOT_FOUND
    );
    if (data.driverId) await BusService.assertDriverAvailable(data.driverId, busId);

    return prisma.bus.update({
      where: { id: busId },
      data,
      include: busWithRelations,
    });
  }

  static async getBuses() {
    return prisma.bus.findMany({
      include: busWithRelations,
      orderBy: { label: "asc" },
    });
  }

  /** Public view for the live map: no driver details */
  static async getLiveBuses() {
    const buses = await prisma.bus.findMany({
      where: { isActive: true },
      select: {
        id: true,
        label: true,
        status: true,
        capacity: true,
        passengerCount: true,
        latitude: true,
        longitude: true,
        lastLocationAt: true,
        currentStop: { select: { id: true, name: true } },
      },
      orderBy: { label: "asc" },
    });

    return buses.map(({ capacity, passengerCount, ...bus }) => ({
      ...bus,
      seatsLeft: capacity - passengerCount,
    }));
  }
}
