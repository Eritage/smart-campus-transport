import { Router } from "express";
import { requireAuth } from "../../../middleware/requireAuth.js";
import { authorize } from "../../../middleware/protectRoute.js";
import { UserRole } from "../../../generated/prisma/client.js";
import { BusController } from "./bus.controller.js";

const busRouter = Router();
const busController = new BusController();

// public live map
busRouter.get("/live", busController.getLiveBusesHandler);

// admin
busRouter.get(
  "/",
  requireAuth,
  authorize(UserRole.ADMIN),
  busController.getBusesHandler
);
busRouter.post(
  "/",
  requireAuth,
  authorize(UserRole.ADMIN),
  busController.createBusHandler
);
busRouter.patch(
  "/:busId",
  requireAuth,
  authorize(UserRole.ADMIN),
  busController.updateBusHandler
);

export default busRouter;
