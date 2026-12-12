import { createServer } from "node:http";
import express from "express";
import { fileURLToPath } from "node:url";
import { ENV, isWhatsappEnabled } from "./config/env.js";
import { configureRoutes } from "./routes/index.js";
import { prisma } from "./config/db/index.js";
import { configureMiddleware } from "./middleware/index.js";
import errorHandler from "./middleware/errorHandler.js";
import { initSocket } from "./realtime/socket.js";
import logger from "./config/logger.js";

const app = express();
configureMiddleware(app);
// Web apps (coordinator dashboard, driver app, student chat) are served from backend/public.
// Map + QR scanner libraries are served locally so the demo doesn't depend on a CDN.
const fromRoot = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
app.use("/vendor/leaflet", express.static(fromRoot("node_modules/leaflet/dist")));
app.use("/vendor/html5-qrcode", express.static(fromRoot("node_modules/html5-qrcode")));
app.use(
  express.static(fileURLToPath(new URL("../public", import.meta.url)), {
    extensions: ["html"],
  })
);
configureRoutes(app);
app.use(errorHandler);

const server = createServer(app);
initSocket(server);

const start = async () => {
  try {
    await prisma.$connect();
    try {
      await prisma.$queryRaw`SELECT 1`;
      logger.info("Connected to PostgreSQL database successfully");
    } catch (error) {
      logger.warn(
        { err: error },
        "Prisma initialized, but the PostgreSQL warm-up query failed"
      );
    }

    server.listen(ENV.PORT, () => {
      logger.info(`Server is running on http://localhost:${ENV.PORT}`);
      logger.info(
        `Payments: ${ENV.PAYMENT_PROVIDER} · WhatsApp: ${isWhatsappEnabled ? "enabled" : "simulator only"}`
      );
    });
  } catch (error) {
    logger.error({ err: error }, "Failed to initialize Prisma client");
    process.exit(1);
  }
};

start();
