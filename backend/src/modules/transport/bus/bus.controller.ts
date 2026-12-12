import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { CREATED, OK } from "../../../constants/http.js";
import {
  busIdParamSchema,
  createBusSchema,
  updateBusSchema,
} from "./bus.schema.js";
import { BusService } from "./bus.service.js";

export class BusController {
  createBusHandler = catchErrors(async (req: Request, res: Response) => {
    const request = createBusSchema.parse(req.body);

    const bus = await BusService.createBus(request);

    res.status(CREATED).json(
      apiResponse({
        message: messages[MessageKey.BUS_CREATED_SUCCESSFULLY],
        data: { bus },
        code: MessageKey.BUS_CREATED_SUCCESSFULLY,
      })
    );
  });

  updateBusHandler = catchErrors(async (req: Request, res: Response) => {
    const { busId } = busIdParamSchema.parse(req.params);
    const request = updateBusSchema.parse(req.body);

    const bus = await BusService.updateBus(busId, request);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.BUS_UPDATED_SUCCESSFULLY],
        data: { bus },
        code: MessageKey.BUS_UPDATED_SUCCESSFULLY,
      })
    );
  });

  getBusesHandler = catchErrors(async (_req: Request, res: Response) => {
    const buses = await BusService.getBuses();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.BUSES_FETCHED_SUCCESSFULLY],
        data: { buses },
        code: MessageKey.BUSES_FETCHED_SUCCESSFULLY,
      })
    );
  });

  getLiveBusesHandler = catchErrors(async (_req: Request, res: Response) => {
    const buses = await BusService.getLiveBuses();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.BUSES_FETCHED_SUCCESSFULLY],
        data: { buses },
        code: MessageKey.BUSES_FETCHED_SUCCESSFULLY,
      })
    );
  });
}
