import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { CREATED, OK } from "../../../constants/http.js";
import {
  createStopSchema,
  nearestStopQuerySchema,
  stopIdParamSchema,
  updateStopSchema,
} from "./stop.schema.js";
import { StopService } from "./stop.service.js";

export class StopController {
  getStopsHandler = catchErrors(async (_req: Request, res: Response) => {
    const stops = await StopService.getActiveStops();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.STOPS_FETCHED_SUCCESSFULLY],
        data: { stops },
        code: MessageKey.STOPS_FETCHED_SUCCESSFULLY,
      })
    );
  });

  getAllStopsHandler = catchErrors(async (_req: Request, res: Response) => {
    const stops = await StopService.getAllStops();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.STOPS_FETCHED_SUCCESSFULLY],
        data: { stops },
        code: MessageKey.STOPS_FETCHED_SUCCESSFULLY,
      })
    );
  });

  getNearestStopHandler = catchErrors(async (req: Request, res: Response) => {
    const query = nearestStopQuerySchema.parse(req.query);

    const nearest = await StopService.findNearestStop(query);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.NEAREST_STOP_FOUND],
        data: nearest,
        code: MessageKey.NEAREST_STOP_FOUND,
      })
    );
  });

  createStopHandler = catchErrors(async (req: Request, res: Response) => {
    const request = createStopSchema.parse(req.body);

    const stop = await StopService.createStop(request);

    res.status(CREATED).json(
      apiResponse({
        message: messages[MessageKey.STOP_CREATED_SUCCESSFULLY],
        data: { stop },
        code: MessageKey.STOP_CREATED_SUCCESSFULLY,
      })
    );
  });

  updateStopHandler = catchErrors(async (req: Request, res: Response) => {
    const { stopId } = stopIdParamSchema.parse(req.params);
    const request = updateStopSchema.parse(req.body);

    const stop = await StopService.updateStop(stopId, request);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.STOP_UPDATED_SUCCESSFULLY],
        data: { stop },
        code: MessageKey.STOP_UPDATED_SUCCESSFULLY,
      })
    );
  });
}
