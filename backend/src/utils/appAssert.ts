import assert from "node:assert";
import type { HttpStatusCode } from "../constants/http.js";
import AppError from "./AppErrors.js";
import { MessageKey } from "../constants/messageKeys.js";

type AppAssert = (
  condition: any,
  httpStatusCode: HttpStatusCode,
  message: string,
  appErrorCode: MessageKey,
  success?: boolean
) => asserts condition;

/**
 * Asserts a condition and throws an AppError if the condition is false
 */
const appAssert: AppAssert = (
  condition,
  httpStatusCode,
  message,
  appErrorCode,
  success = false
) =>
  assert(
    condition,
    new AppError(httpStatusCode, message, appErrorCode, success)
  );

export default appAssert;
