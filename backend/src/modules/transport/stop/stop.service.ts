import { prisma } from "../../../config/db/index.js";
import { NOT_FOUND } from "../../../constants/http.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import appAssert from "../../../utils/appAssert.js";
import { distanceInMeters } from "../../../utils/geo.js";
import {
  CreateStopInput,
  NearestStopQuery,
  UpdateStopInput,
} from "./stop.schema.js";

export class StopService {
  static async getActiveStops() {
    return prisma.busStop.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
  }

  static async getAllStops() {
    return prisma.busStop.findMany({ orderBy: { name: "asc" } });
  }

  static async getStopById(stopId: string) {
    const stop = await prisma.busStop.findUnique({ where: { id: stopId } });
    appAssert(
      stop && stop.isActive,
      NOT_FOUND,
      messages[MessageKey.STOP_NOT_FOUND],
      MessageKey.STOP_NOT_FOUND
    );
    return stop;
  }

  static async createStop(data: CreateStopInput) {
    return prisma.busStop.create({ data });
  }

  static async updateStop(stopId: string, data: UpdateStopInput) {
    const stop = await prisma.busStop.findUnique({ where: { id: stopId } });
    appAssert(
      stop,
      NOT_FOUND,
      messages[MessageKey.STOP_NOT_FOUND],
      MessageKey.STOP_NOT_FOUND
    );
    return prisma.busStop.update({ where: { id: stopId }, data });
  }

  /** Maps a shared WhatsApp location to the closest recognised stop */
  static async findNearestStop({ latitude, longitude }: NearestStopQuery) {
    const stops = await StopService.getActiveStops();
    appAssert(
      stops.length > 0,
      NOT_FOUND,
      messages[MessageKey.STOP_NOT_FOUND],
      MessageKey.STOP_NOT_FOUND
    );

    const ranked = stops
      .map((stop) => ({
        stop,
        distanceMeters: Math.round(
          distanceInMeters({ latitude, longitude }, stop)
        ),
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    return ranked[0];
  }
}
