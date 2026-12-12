import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { getAuthUser } from "../../../utils/getAuthUser.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { OK } from "../../../constants/http.js";
import { scanTicketSchema, updateLocationSchema } from "./trip.schema.js";
import { TripService } from "./trip.service.js";

export class TripController {
  getAssignmentHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);

    const assignment = await TripService.getAssignment(userId);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.ASSIGNMENT_FETCHED_SUCCESSFULLY],
        data: assignment,
        code: MessageKey.ASSIGNMENT_FETCHED_SUCCESSFULLY,
      })
    );
  });

  updateLocationHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);
    const request = updateLocationSchema.parse(req.body);

    const result = await TripService.updateLocation(userId, request);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.LOCATION_UPDATED_SUCCESSFULLY],
        data: result,
        code: MessageKey.LOCATION_UPDATED_SUCCESSFULLY,
      })
    );
  });

  markArrivedHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);

    const result = await TripService.markArrived(userId);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.BUS_ARRIVED_SUCCESSFULLY],
        data: result,
        code: MessageKey.BUS_ARRIVED_SUCCESSFULLY,
      })
    );
  });

  scanTicketHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);
    const request = scanTicketSchema.parse(req.body);

    const result = await TripService.scanTicket(userId, request);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.SCAN_ACCEPTED],
        data: result,
        code: MessageKey.SCAN_ACCEPTED,
      })
    );
  });

  departHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);

    const result = await TripService.depart(userId);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.BUS_DEPARTED_SUCCESSFULLY],
        data: result,
        code: MessageKey.BUS_DEPARTED_SUCCESSFULLY,
      })
    );
  });

  completeTripHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);

    const result = await TripService.completeTrip(userId);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.TRIP_COMPLETED_SUCCESSFULLY],
        data: result,
        code: MessageKey.TRIP_COMPLETED_SUCCESSFULLY,
      })
    );
  });
}
