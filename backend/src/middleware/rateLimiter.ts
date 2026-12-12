import type { NextFunction, Request, Response } from "express";
import { RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";
import { TOO_MANY_REQUESTS } from "../constants/http.js";
import { MessageKey } from "../constants/messageKeys.js";
import { apiError } from "../utils/apiErrors.js";
import { getRequestPath } from "../utils/getRequestPath.js";

type Identity = "ip" | "user";

/**
 * In-memory limiter (no Redis needed for the hackathon).
 * Swap RateLimiterMemory for RateLimiterRedis when running multiple instances.
 */
export const createRateLimiter = ({
  keyPrefix,
  points,
  duration,
  blockDuration = 0,
  identity = "ip",
}: {
  keyPrefix: string;
  points: number;
  duration: number;
  blockDuration?: number;
  identity?: Identity;
}) => {
  const limiter = new RateLimiterMemory({
    keyPrefix,
    points,
    duration,
    blockDuration,
  });

  return async (req: Request, res: Response, next: NextFunction) => {
    const key =
      identity === "user" && req.user ? req.user.userId : req.ip ?? "unknown";
    try {
      await limiter.consume(key);
      next();
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        const retryAfter = Math.ceil(error.msBeforeNext / 1000);
        res.setHeader("Retry-After", String(retryAfter));
        res.status(TOO_MANY_REQUESTS).json(
          apiError({
            statusCode: TOO_MANY_REQUESTS,
            errorCode: MessageKey.RATE_LIMIT_EXCEEDED,
            path: getRequestPath(req),
            retryAfter,
          })
        );
        return;
      }
      next(error);
    }
  };
};
