import { Response, NextFunction, Request } from "express";
import { FORBIDDEN, UNAUTHORIZED } from "../constants/http.js";
import { UserRole } from "../generated/prisma/client.js";
import appAssert from "../utils/appAssert.js";
import { MessageKey } from "../constants/messageKeys.js";
import { messages } from "../constants/messages.en.js";

export const authorize =
  (...allowedRoles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    appAssert(
      req.user,
      UNAUTHORIZED,
      messages[MessageKey.AUTH_UNAUTHORIZED],
      MessageKey.AUTH_UNAUTHORIZED
    );
    appAssert(
      allowedRoles.includes(req.user.role),
      FORBIDDEN,
      messages[MessageKey.AUTH_FORBIDDEN],
      MessageKey.AUTH_FORBIDDEN
    );
    next();
  };
