import { Router } from "express";
import { requireAuth } from "../../../middleware/requireAuth.js";
import { authorize } from "../../../middleware/protectRoute.js";
import { UserRole } from "../../../generated/prisma/client.js";
import { DriverController } from "./driver.controller.js";

const driverRouter = Router();
const driverController = new DriverController();

driverRouter.get(
  "/",
  requireAuth,
  authorize(UserRole.ADMIN),
  driverController.getDriversHandler
);
driverRouter.post(
  "/",
  requireAuth,
  authorize(UserRole.ADMIN),
  driverController.createDriverHandler
);

export default driverRouter;
