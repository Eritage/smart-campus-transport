import jwt, { type VerifyOptions, type SignOptions } from "jsonwebtoken";
import { ENV } from "../config/env.js";
import type { UserRole } from "../generated/prisma/client.js";

export type AccessTokenPayload = {
  userId: string;
  sessionId: string;
  role: UserRole;
};

type SignOptionsWithSecret = SignOptions & { secret: string };

export const accessTokenSignOptions: SignOptionsWithSecret = {
  expiresIn: "12h",
  secret: ENV.JWT_SECRET,
};

export const signToken = (
  payload: AccessTokenPayload,
  options: SignOptionsWithSecret = accessTokenSignOptions
) => {
  const { secret, ...signOpts } = options;
  return jwt.sign(payload, secret, signOpts);
};

export const verifyToken = <TPayload extends object = AccessTokenPayload>(
  token: string,
  options?: VerifyOptions & { secret?: string }
): TPayload => {
  const { secret = ENV.JWT_SECRET, ...verifyOpts } = options || {};

  return jwt.verify(token, secret, {
    ...verifyOpts,
    algorithms: ["HS256"],
  }) as TPayload;
};
