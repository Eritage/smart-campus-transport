import { Express, Request, Response } from "express";
import { prisma } from "../config/db/index.js";
import { NOT_FOUND, OK, SERVICE_UNAVAILABLE } from "../constants/http.js";
import { MessageKey } from "../constants/messageKeys.js";
import logger from "../config/logger.js";
import { apiError } from "../utils/apiErrors.js";
import { getRequestPath } from "../utils/getRequestPath.js";
import authRouter from "../modules/shared/auth/auth.routes.js";
import settingsRouter from "../modules/admin/settings/settings.routes.js";
import driverRouter from "../modules/admin/driver/driver.routes.js";
import stopRouter from "../modules/transport/stop/stop.routes.js";
import busRouter from "../modules/transport/bus/bus.routes.js";
import ticketRouter from "../modules/student/ticket/ticket.routes.js";
import queueRouter from "../modules/student/queue/queue.routes.js";
import paymentRouter from "../modules/payment/payment.routes.js";
import dispatchRouter from "../modules/dispatch/dispatch.routes.js";
import tripRouter from "../modules/driver/trip/trip.routes.js";
import {
  chatRouter,
  whatsappWebhookRouter,
} from "../modules/whatsapp/whatsapp.routes.js";

export const configureRoutes = (app: Express) => {
  app.get("/health", async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;

      res.status(OK).json({
        status: "Healthy",
        message: "API and PostgreSQL Database are running seamlessly!",
      });
    } catch (error) {
      logger.error({ err: error }, "Database connection failed:");
      res.status(SERVICE_UNAVAILABLE).json({
        status: "Error",
        message: "API is running, but the Database connection failed.",
      });
    }
  });

  const apiV1 = "/api/v1";
  // staff
  app.use(`${apiV1}/auth`, authRouter);
  app.use(`${apiV1}/admin/settings`, settingsRouter);
  app.use(`${apiV1}/admin/drivers`, driverRouter);
  app.use(`${apiV1}/dispatches`, dispatchRouter);
  app.use(`${apiV1}/driver`, tripRouter);
  // shared / public
  app.use(`${apiV1}/stops`, stopRouter);
  app.use(`${apiV1}/buses`, busRouter);
  // students
  app.use(`${apiV1}/tickets`, ticketRouter);
  app.use(`${apiV1}/queue`, queueRouter);
  app.use(`${apiV1}/payments`, paymentRouter);
  app.use(`${apiV1}/chat`, chatRouter);
  // integrations
  app.use("/webhooks/whatsapp", whatsappWebhookRouter);

  app.use((req: Request, res: Response) => {
    res.status(NOT_FOUND).json(
      apiError({
        statusCode: NOT_FOUND,
        errorCode: MessageKey.ROUTE_NOT_FOUND,
        path: getRequestPath(req),
      })
    );
  });
};
