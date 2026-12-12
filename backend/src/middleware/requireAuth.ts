import { Request, Response, NextFunction } from "express";
import { UNAUTHORIZED } from "../constants/http.js";
import appAssert from "../utils/appAssert.js";
import { verifyToken, AccessTokenPayload } from "../utils/jwt.js";
import { prisma } from "../config/db/index.js";
import { messages } from "../constants/messages.en.js";
import { MessageKey } from "../constants/messageKeys.js";
import { ACCESS_TOKEN_COOKIE } from "../utils/cookies.js";

const getBearerToken = (req: Request) => {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice(7) : undefined;
};

/** Accepts an Authorization: Bearer header (preferred) or the accessToken cookie */
export const requireAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const accessToken = getBearerToken(req) ?? req.cookies?.[ACCESS_TOKEN_COOKIE];

  appAssert(
    accessToken,
    UNAUTHORIZED,
    messages[MessageKey.AUTH_UNAUTHORIZED],
    MessageKey.AUTH_UNAUTHORIZED
  );

  const payload = verifyToken<AccessTokenPayload>(accessToken);
  appAssert(
    payload,
    UNAUTHORIZED,
    messages[MessageKey.AUTH_SESSION_INVALID],
    MessageKey.AUTH_SESSION_INVALID
  );

  const session = await prisma.session.findUnique({
    where: { id: payload.sessionId },
    include: { user: true },
  });

  appAssert(
    session,
    UNAUTHORIZED,
    messages[MessageKey.AUTH_SESSION_INVALID],
    MessageKey.AUTH_SESSION_INVALID
  );
  appAssert(
    session.expiresAt > new Date(),
    UNAUTHORIZED,
    messages[MessageKey.AUTH_SESSION_EXPIRED],
    MessageKey.AUTH_SESSION_EXPIRED
  );
  appAssert(
    session.user.isActive,
    UNAUTHORIZED,
    messages[MessageKey.ACCOUNT_DISABLED],
    MessageKey.ACCOUNT_DISABLED
  );

  req.user = {
    userId: session.user.id,
    sessionId: session.id,
    role: session.user.role,
  };

  next();
};
