import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { authorize } from "../../middleware/protectRoute.js";
import { UserRole } from "../../generated/prisma/client.js";
import { DispatchController } from "./dispatch.controller.js";

const dispatchRouter = Router();
const dispatchController = new DispatchController();

dispatchRouter.use(requireAuth, authorize(UserRole.ADMIN));

dispatchRouter.get("/dashboard", dispatchController.getDashboardHandler);
dispatchRouter.get("/demand", dispatchController.getDemandHandler);
dispatchRouter.get("/recommendations", dispatchController.getRecommendationsHandler);
dispatchRouter.get("/", dispatchController.getActiveDispatchesHandler);
dispatchRouter.post("/", dispatchController.createDispatchHandler);
dispatchRouter.patch("/:dispatchId/cancel", dispatchController.cancelDispatchHandler);

export default dispatchRouter;
