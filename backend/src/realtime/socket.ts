import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { prisma } from "../config/db/index.js";
import logger from "../config/logger.js";
import { allowedOrigins } from "../middleware/index.js";
import { UserRole } from "../generated/prisma/client.js";
import { verifyToken } from "../utils/jwt.js";
import { normalizePhone } from "../utils/string.js";
import { ACCESS_TOKEN_COOKIE } from "../utils/cookies.js";
import { Rooms, SocketEvent } from "./events.js";

let io: Server | null = null;

const readCookie = (cookieHeader: string | undefined, name: string) =>
  cookieHeader
    ?.split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === name)?.[1];

/**
 * Rooms:
 *  - admins: logged-in ADMIN users (dashboard)
 *  - bus:<busId>: the driver of that bus
 *  - student:<phone>: web chat simulator / student map page
 * Bus positions are broadcast to everyone for the public live map.
 */
export const initSocket = (server: HttpServer) => {
  io = new Server(server, {
    cors: { origin: allowedOrigins, credentials: true },
  });

  io.on("connection", async (socket) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      readCookie(socket.handshake.headers.cookie, ACCESS_TOKEN_COOKIE);

    if (token) {
      try {
        const payload = verifyToken(token);
        if (payload.role === UserRole.ADMIN) {
          socket.join(Rooms.admins);
        }
        if (payload.role === UserRole.DRIVER) {
          const bus = await prisma.bus.findUnique({
            where: { driverId: payload.userId },
            select: { id: true },
          });
          if (bus) socket.join(Rooms.bus(bus.id));
        }
      } catch {
        logger.warn("Socket connected with an invalid token; treated as public");
      }
    }

    socket.on(SocketEvent.SUBSCRIBE_STUDENT, (data: { phone?: string }) => {
      if (data?.phone) socket.join(Rooms.student(normalizePhone(data.phone)));
    });
  });

  return io;
};

export const emitToAdmins = (event: SocketEvent, payload: unknown) =>
  io?.to(Rooms.admins).emit(event, payload);

export const emitToBus = (busId: string, event: SocketEvent, payload: unknown) =>
  io?.to(Rooms.bus(busId)).emit(event, payload);

export const emitToStudent = (
  phone: string,
  event: SocketEvent,
  payload: unknown
) => io?.to(Rooms.student(phone)).emit(event, payload);

export const emitToAll = (event: SocketEvent, payload: unknown) =>
  io?.emit(event, payload);
