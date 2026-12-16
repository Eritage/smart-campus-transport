import { Router } from "express";
import { requireAuth } from "../../../middleware/requireAuth.js";
import { authorize } from "../../../middleware/protectRoute.js";
import { UserRole } from "../../../generated/prisma/client.js";
import { StopController } from "./stop.controller.js";

const stopRouter = Router();
const stopController = new StopController();

// public (WhatsApp bot, student pages)
stopRouter.get("/", stopController.getStopsHandler);
stopRouter.get("/nearest", stopController.getNearestStopHandler);

// admin
stopRouter.get(
  "/all",
  requireAuth,
  authorize(UserRole.ADMIN),
  stopController.getAllStopsHandler
);
stopRouter.post(
  "/",
  requireAuth,
  authorize(UserRole.ADMIN),
  stopController.createStopHandler
);
stopRouter.patch(
  "/:stopId",
  requireAuth,
  authorize(UserRole.ADMIN),
  stopController.updateStopHandler
);

export default stopRouter;
