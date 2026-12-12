import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { CREATED, OK } from "../../../constants/http.js";
import { createDriverSchema } from "./driver.schema.js";
import { DriverService } from "./driver.service.js";

export class DriverController {
  createDriverHandler = catchErrors(async (req: Request, res: Response) => {
    const request = createDriverSchema.parse(req.body);

    const driver = await DriverService.createDriver(request);

    res.status(CREATED).json(
      apiResponse({
        message: messages[MessageKey.DRIVER_CREATED_SUCCESSFULLY],
        data: { driver },
        code: MessageKey.DRIVER_CREATED_SUCCESSFULLY,
      })
    );
  });

  getDriversHandler = catchErrors(async (_req: Request, res: Response) => {
    const drivers = await DriverService.getDrivers();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.DRIVERS_FETCHED_SUCCESSFULLY],
        data: { drivers },
        code: MessageKey.DRIVERS_FETCHED_SUCCESSFULLY,
      })
    );
  });
}
