import { Request } from "express";
import { UNAUTHORIZED } from "../constants/http.js";
import { MessageKey } from "../constants/messageKeys.js";
import { messages } from "../constants/messages.en.js";
import appAssert from "./appAssert.js";

export const getAuthUser = (req: Request) => {
  appAssert(
    req.user,
    UNAUTHORIZED,
    messages[MessageKey.AUTH_UNAUTHORIZED],
    MessageKey.AUTH_UNAUTHORIZED
  );
  return req.user;
};
