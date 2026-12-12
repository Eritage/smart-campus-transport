import express, { urlencoded, Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ENV } from "../config/env.js";
import { globalLimiter } from "../utils/rateLimiters.js";

export const allowedOrigins =
  ENV.APP_ORIGIN === "*"
    ? true
    : ENV.APP_ORIGIN.split(",").map((origin) => origin.trim());

export const configureMiddleware = (app: Express) => {
  app.set("trust proxy", 1);
  app.use(
    express.json({
      // keep the raw body so Paystack / WhatsApp webhook signatures can be verified
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(urlencoded({ extended: false }));
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use(cookieParser());
  app.use(globalLimiter);
};
