import { UserRole } from "../generated/prisma/client.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        sessionId: string;
        role: UserRole;
      };

      rawBody?: Buffer;
    }
  }
}

export {};
