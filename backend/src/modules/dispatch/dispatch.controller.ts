import { Request, Response } from "express";
import catchErrors from "../../utils/catchErrors.js";
import { apiResponse } from "../../utils/apiResponse.js";
import { getAuthUser } from "../../utils/getAuthUser.js";
import { MessageKey } from "../../constants/messageKeys.js";
import { messages } from "../../constants/messages.en.js";
import { CREATED, OK } from "../../constants/http.js";
import { createDispatchSchema, dispatchIdParamSchema } from "./dispatch.schema.js";
import { DispatchService } from "./dispatch.service.js";

export class DispatchController {
  getDashboardHandler = catchErrors(async (_req: Request, res: Response) => {
    const dashboard = await DispatchService.getDashboard();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.DASHBOARD_FETCHED_SUCCESSFULLY],
        data: dashboard,
        code: MessageKey.DASHBOARD_FETCHED_SUCCESSFULLY,
      })
    );
  });

  getDemandHandler = catchErrors(async (_req: Request, res: Response) => {
    const demand = await DispatchService.getDemand();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.DEMAND_FETCHED_SUCCESSFULLY],
        data: { demand },
        code: MessageKey.DEMAND_FETCHED_SUCCESSFULLY,
      })
    );
  });

  getRecommendationsHandler = catchErrors(async (_req: Request, res: Response) => {
    const result = await DispatchService.getRecommendations();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.RECOMMENDATIONS_FETCHED_SUCCESSFULLY],
        data: result,
        code: MessageKey.RECOMMENDATIONS_FETCHED_SUCCESSFULLY,
      })
    );
  });

  getActiveDispatchesHandler = catchErrors(async (_req: Request, res: Response) => {
    const dispatches = await DispatchService.getActiveDispatches();

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.DISPATCHES_FETCHED_SUCCESSFULLY],
        data: { dispatches },
        code: MessageKey.DISPATCHES_FETCHED_SUCCESSFULLY,
      })
    );
  });

  createDispatchHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);
    const request = createDispatchSchema.parse(req.body);

    const result = await DispatchService.createDispatch(userId, request);

    res.status(CREATED).json(
      apiResponse({
        message: messages[MessageKey.DISPATCH_CREATED_SUCCESSFULLY],
        data: result,
        code: MessageKey.DISPATCH_CREATED_SUCCESSFULLY,
      })
    );
  });

  cancelDispatchHandler = catchErrors(async (req: Request, res: Response) => {
    const { dispatchId } = dispatchIdParamSchema.parse(req.params);

    await DispatchService.cancelDispatch(dispatchId);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.DISPATCH_CANCELLED_SUCCESSFULLY],
        code: MessageKey.DISPATCH_CANCELLED_SUCCESSFULLY,
      })
    );
  });
}
