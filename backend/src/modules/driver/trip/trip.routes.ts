import { Router } from "express";
import { requireAuth } from "../../../middleware/requireAuth.js";
import { authorize } from "../../../middleware/protectRoute.js";
import { UserRole } from "../../../generated/prisma/client.js";
import { TripController } from "./trip.controller.js";

const tripRouter = Router();
const tripController = new TripController();

tripRouter.use(requireAuth, authorize(UserRole.DRIVER));

tripRouter.get("/assignment", tripController.getAssignmentHandler);
tripRouter.post("/location", tripController.updateLocationHandler);
tripRouter.post("/arrived", tripController.markArrivedHandler);
tripRouter.post("/scan", tripController.scanTicketHandler);
tripRouter.post("/depart", tripController.departHandler);
tripRouter.post("/complete", tripController.completeTripHandler);

export default tripRouter;
