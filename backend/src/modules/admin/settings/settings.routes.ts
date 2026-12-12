import { Router } from "express";
import { requireAuth } from "../../../middleware/requireAuth.js";
import { authorize } from "../../../middleware/protectRoute.js";
import { UserRole } from "../../../generated/prisma/client.js";
import { SettingsController } from "./settings.controller.js";

const settingsRouter = Router();
const settingsController = new SettingsController();

settingsRouter.get(
  "/",
  requireAuth,
  authorize(UserRole.ADMIN),
  settingsController.getSettingsHandler
);
settingsRouter.patch(
  "/",
  requireAuth,
  authorize(UserRole.ADMIN),
  settingsController.updateSettingsHandler
);

export default settingsRouter;
