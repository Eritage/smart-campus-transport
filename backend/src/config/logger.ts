import pino from "pino";
import { ENV } from "./env.js";

const logger = pino({
  level: "info",
  transport:
    ENV.NODE_ENV === "development"
      ? {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard",
            ignore: "pid,hostname",
          },
        }
      : undefined,
});

export default logger;
