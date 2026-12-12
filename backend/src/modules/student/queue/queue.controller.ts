import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { CREATED, OK } from "../../../constants/http.js";
import {
  joinQueueSchema,
  leaveQueueSchema,
  queueTicketParamSchema,
} from "./queue.schema.js";
import { QueueService } from "./queue.service.js";

export class QueueController {
  joinQueueHandler = catchErrors(async (req: Request, res: Response) => {
    const request = joinQueueSchema.parse(req.body);

    const queue = await QueueService.joinQueue(request);

    res.status(CREATED).json(
      apiResponse({
        message: messages[MessageKey.QUEUE_JOINED_SUCCESSFULLY],
        data: { queue },
        code: MessageKey.QUEUE_JOINED_SUCCESSFULLY,
      })
    );
  });

  getQueueStatusHandler = catchErrors(async (req: Request, res: Response) => {
    const { ticketReference } = queueTicketParamSchema.parse(req.params);

    const queue = await QueueService.getQueueStatus(ticketReference);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.QUEUE_POSITION_FETCHED],
        data: { queue },
        code: MessageKey.QUEUE_POSITION_FETCHED,
      })
    );
  });

  leaveQueueHandler = catchErrors(async (req: Request, res: Response) => {
    const request = leaveQueueSchema.parse(req.body);

    await QueueService.leaveQueue(request);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.QUEUE_LEFT_SUCCESSFULLY],
        code: MessageKey.QUEUE_LEFT_SUCCESSFULLY,
      })
    );
  });
}
