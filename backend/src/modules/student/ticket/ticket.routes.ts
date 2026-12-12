import { Router } from "express";
import { publicIpLimiter } from "../../../utils/rateLimiters.js";
import { TicketController } from "./ticket.controller.js";

const ticketRouter = Router();
const ticketController = new TicketController();

ticketRouter.post("/", publicIpLimiter, ticketController.createTicketHandler);
ticketRouter.get("/student/:phone", publicIpLimiter, ticketController.getStudentTicketsHandler);
ticketRouter.get("/:reference", publicIpLimiter, ticketController.getTicketHandler);
ticketRouter.get("/:reference/qr.png", ticketController.getTicketQrHandler);

export default ticketRouter;
