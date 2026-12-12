import { HttpStatusCode } from "../constants/http.js";
import { messages } from "../constants/messages.en.js";
import { MessageKey } from "../constants/messageKeys.js";

export const apiError = ({
  statusCode,
  errorCode,
  path,
  message,
  errors,
  retryAfter,
}: {
  statusCode: HttpStatusCode;
  errorCode: MessageKey;
  path: string;
  message?: string;
  errors?: { path: string; message: string }[];
  retryAfter?: number;
}) => ({
  success: false,
  statusCode,
  message: message ?? messages[errorCode],
  errorCode,
  path,
  errors,
  retryAfter,
});
