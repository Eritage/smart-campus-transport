import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { OK } from "../../../constants/http.js";
import { updateSettingsSchema } from "./settings.schema.js";
import { SettingsService } from "./settings.service.js";

export class SettingsController {
  getSettingsHandler = catchErrors(async (_req: Request, res: Response) => {
    const settings = await SettingsService.getSettings();
    const currentPeriod = SettingsService.getCurrentPeriod(settings);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.SETTINGS_FETCHED_SUCCESSFULLY],
        data: { settings, currentPeriod },
        code: MessageKey.SETTINGS_FETCHED_SUCCESSFULLY,
      })
    );
  });

  updateSettingsHandler = catchErrors(async (req: Request, res: Response) => {
    const request = updateSettingsSchema.parse(req.body);

    const settings = await SettingsService.updateSettings(request);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.SETTINGS_UPDATED_SUCCESSFULLY],
        data: { settings },
        code: MessageKey.SETTINGS_UPDATED_SUCCESSFULLY,
      })
    );
  });
}
