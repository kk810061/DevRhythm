import { Router } from "express";
import { authLimiter, apiLimiter } from "../middleware/rateLimiter.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { authMiddleware } from "../middleware/auth.js";
import { register, login, me, logout } from "../controllers/auth.controller.js";

const router = Router();

router.post("/register", authLimiter, requireDatabase, register);
router.post("/login", authLimiter, requireDatabase, login);
router.get("/me", apiLimiter, authMiddleware, requireDatabase, me);
router.post("/logout", apiLimiter, logout);

export default router;
