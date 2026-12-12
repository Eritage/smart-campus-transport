import { CookieOptions, Response } from "express";
import { ENV } from "../config/env.js";

export const ACCESS_TOKEN_COOKIE = "accessToken";
const TWELVE_HOURS = 12 * 60 * 60 * 1000;

const defaults: CookieOptions = {
  httpOnly: true,
  sameSite: ENV.NODE_ENV === "production" ? "none" : "lax",
  secure: ENV.NODE_ENV === "production",
};

export const setAuthCookies = (res: Response, accessToken: string) =>
  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...defaults,
    maxAge: TWELVE_HOURS,
  });

export const clearAuthCookies = (res: Response) =>
  res.clearCookie(ACCESS_TOKEN_COOKIE, defaults);
