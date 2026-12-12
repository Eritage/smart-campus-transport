import { Router } from "express";
import { publicIpLimiter } from "../../../utils/rateLimiters.js";
import { QueueController } from "./queue.controller.js";

const queueRouter = Router();
const queueController = new QueueController();

queueRouter.post("/", publicIpLimiter, queueController.joinQueueHandler);
queueRouter.post("/leave", publicIpLimiter, queueController.leaveQueueHandler);
queueRouter.get("/:ticketReference", publicIpLimiter, queueController.getQueueStatusHandler);

export default queueRouter;
