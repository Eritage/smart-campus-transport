import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { CREATED, OK } from "../../../constants/http.js";
import {
  createTicketSchema,
  studentPhoneParamSchema,
  ticketReferenceParamSchema,
} from "./ticket.schema.js";
import { TicketService } from "./ticket.service.js";

export class TicketController {
  createTicketHandler = catchErrors(async (req: Request, res: Response) => {
    const request = createTicketSchema.parse(req.body);

    const { ticket, checkoutUrl } = await TicketService.createTicket(request);

    res.status(CREATED).json(
      apiResponse({
        message: messages[MessageKey.TICKET_CREATED_SUCCESSFULLY],
        data: { ticket, checkoutUrl },
        code: MessageKey.TICKET_CREATED_SUCCESSFULLY,
      })
    );
  });

  getTicketHandler = catchErrors(async (req: Request, res: Response) => {
    const { reference } = ticketReferenceParamSchema.parse(req.params);

    const ticket = await TicketService.getTicketByReference(reference);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.TICKET_FETCHED_SUCCESSFULLY],
        data: { ticket },
        code: MessageKey.TICKET_FETCHED_SUCCESSFULLY,
      })
    );
  });

  getTicketQrHandler = catchErrors(async (req: Request, res: Response) => {
    const { reference } = ticketReferenceParamSchema.parse(req.params);

    const png = await TicketService.getTicketQrPng(reference);

    res.status(OK).type("png").setHeader("Cache-Control", "no-store").send(png);
  });

  getStudentTicketsHandler = catchErrors(async (req: Request, res: Response) => {
    const { phone } = studentPhoneParamSchema.parse(req.params);

    const tickets = await TicketService.getStudentTickets(phone);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.TICKETS_FETCHED_SUCCESSFULLY],
        data: { tickets },
        code: MessageKey.TICKETS_FETCHED_SUCCESSFULLY,
      })
    );
  });
}
