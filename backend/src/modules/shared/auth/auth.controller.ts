import { Request, Response } from "express";
import catchErrors from "../../../utils/catchErrors.js";
import { apiResponse } from "../../../utils/apiResponse.js";
import { getAuthUser } from "../../../utils/getAuthUser.js";
import { clearAuthCookies, setAuthCookies } from "../../../utils/cookies.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import { OK } from "../../../constants/http.js";
import { loginSchema } from "./auth.schema.js";
import { AuthService } from "./auth.service.js";

export class AuthController {
  loginHandler = catchErrors(async (req: Request, res: Response) => {
    const request = loginSchema.parse(req.body);

    const { user, accessToken } = await AuthService.login(
      request,
      req.headers["user-agent"]
    );

    // token is also returned in the body so mobile apps / Postman can use a Bearer header
    setAuthCookies(res, accessToken).status(OK).json(
      apiResponse({
        message: messages[MessageKey.AUTH_LOGIN_SUCCESS],
        data: { user, accessToken },
        code: MessageKey.AUTH_LOGIN_SUCCESS,
      })
    );
  });

  logoutHandler = catchErrors(async (req: Request, res: Response) => {
    const { sessionId } = getAuthUser(req);

    await AuthService.logout(sessionId);

    clearAuthCookies(res).status(OK).json(
      apiResponse({
        message: messages[MessageKey.AUTH_LOGOUT_SUCCESS],
        code: MessageKey.AUTH_LOGOUT_SUCCESS,
      })
    );
  });

  getMeHandler = catchErrors(async (req: Request, res: Response) => {
    const { userId } = getAuthUser(req);

    const user = await AuthService.getMe(userId);

    res.status(OK).json(
      apiResponse({
        message: messages[MessageKey.GET_ME_SUCCESS],
        data: { user },
        code: MessageKey.GET_ME_SUCCESS,
      })
    );
  });
}
