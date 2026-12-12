import type { HttpStatusCode } from "../constants/http.js";
import { MessageKey } from "../constants/messageKeys.js";

class AppError extends Error {
  constructor(
    public statusCode: HttpStatusCode,
    public message: string,
    public errorCode: MessageKey,
    public success: boolean = false
  ) {
    super(message);
  }
}

export default AppError;
