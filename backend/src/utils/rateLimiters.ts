import { ENV } from "../config/env.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";

const isDev = ENV.NODE_ENV === "development";

export const globalLimiter = createRateLimiter({
  keyPrefix: "global_ip",
  points: isDev ? 2000 : 600,
  duration: 15 * 60,
});

export const loginIpLimiter = createRateLimiter({
  keyPrefix: "login_ip",
  points: isDev ? 50 : 10,
  duration: 60,
  blockDuration: isDev ? 60 : 60 * 15,
});

export const publicIpLimiter = createRateLimiter({
  keyPrefix: "public_ip",
  points: isDev ? 200 : 60,
  duration: 60,
  blockDuration: 60,
});
