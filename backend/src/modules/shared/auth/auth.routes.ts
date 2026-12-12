import { Router } from "express";
import { requireAuth } from "../../../middleware/requireAuth.js";
import { loginIpLimiter } from "../../../utils/rateLimiters.js";
import { AuthController } from "./auth.controller.js";

const authRouter = Router();
const authController = new AuthController();

authRouter.post("/login", loginIpLimiter, authController.loginHandler);
authRouter.post("/logout", requireAuth, authController.logoutHandler);
authRouter.get("/me", requireAuth, authController.getMeHandler);

export default authRouter;
