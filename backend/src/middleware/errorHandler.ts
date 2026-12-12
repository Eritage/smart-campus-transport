import { Prisma } from "../generated/prisma/client.js";
import type { ErrorRequestHandler, Response } from "express";
import {
  BAD_REQUEST,
  INTERNAL_SERVER_ERROR,
  UNAUTHORIZED,
  SERVICE_UNAVAILABLE,
  CONFLICT,
  NOT_FOUND,
} from "../constants/http.js";
import z from "zod";
import AppError from "../utils/AppErrors.js";
import { apiError } from "../utils/apiErrors.js";
import jwt from "jsonwebtoken";
import logger from "../config/logger.js";
import { MessageKey } from "../constants/messageKeys.js";
import { getRequestPath } from "../utils/getRequestPath.js";

const handleZodError = (res: Response, error: z.ZodError, path: string) => {
  const errors = error.issues.map((e) => ({
    path: e.path.join("."),
    message: e.message,
  }));

  return res.status(BAD_REQUEST).json(
    apiError({
      statusCode: BAD_REQUEST,
      errorCode: MessageKey.VALIDATION_ERROR,
      path,
      errors,
    })
  );
};

const handleAppError = (res: Response, error: AppError, path: string) =>
  res.status(error.statusCode).json(
    apiError({
      statusCode: error.statusCode,
      errorCode: error.errorCode,
      message: error.message,
      path,
    })
  );

const handlePrismaError = (res: Response, error: unknown, path: string) => {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return res.status(SERVICE_UNAVAILABLE).json(
      apiError({
        statusCode: SERVICE_UNAVAILABLE,
        errorCode: MessageKey.SERVICE_TEMPORARILY_UNAVAILABLE,
        path,
      })
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      // Unique constraint violation, e.g. duplicate plate number
      return res.status(CONFLICT).json(
        apiError({
          statusCode: CONFLICT,
          errorCode: MessageKey.DUPLICATE_RECORD,
          path,
        })
      );
    }
    if (error.code === "P2025") {
      return res.status(NOT_FOUND).json(
        apiError({
          statusCode: NOT_FOUND,
          errorCode: MessageKey.RECORD_NOT_FOUND,
          path,
        })
      );
    }
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return res.status(BAD_REQUEST).json(
      apiError({
        statusCode: BAD_REQUEST,
        errorCode: MessageKey.INVALID_DATA,
        path,
      })
    );
  }
  return null;
};

const handleJwtError = (
  res: Response,
  error: jwt.JsonWebTokenError,
  path: string
) => {
  const isExpired = error instanceof jwt.TokenExpiredError;

  return res.status(UNAUTHORIZED).json(
    apiError({
      statusCode: UNAUTHORIZED,
      errorCode: isExpired
        ? MessageKey.AUTH_SESSION_EXPIRED
        : MessageKey.AUTH_SESSION_INVALID,
      path,
    })
  );
};

const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  const path = getRequestPath(req);

  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof z.ZodError) {
    return handleZodError(res, error, path);
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) logger.error({ err: error, path }, "Request failed");
    return handleAppError(res, error, path);
  }

  const prismaResponse = handlePrismaError(res, error, path);
  if (prismaResponse) return prismaResponse;

  if (error instanceof jwt.JsonWebTokenError) {
    return handleJwtError(res, error, path);
  }

  logger.error({ err: error, path }, "Request failed");
  return res.status(INTERNAL_SERVER_ERROR).json(
    apiError({
      statusCode: INTERNAL_SERVER_ERROR,
      errorCode: MessageKey.INTERNAL_SERVER_ERROR,
      path,
    })
  );
};

export default errorHandler;
