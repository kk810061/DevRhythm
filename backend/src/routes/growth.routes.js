import { Router } from "express";
import { apiLimiter } from "../middleware/rateLimiter.js";
import { authMiddleware } from "../middleware/auth.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { createLog, getLogs, updateSettings } from "../controllers/growth.controller.js";

const router = Router();

router.use(apiLimiter, authMiddleware, requireDatabase);

router.post("/log", createLog);
router.get("/logs", getLogs);
router.patch("/settings", updateSettings);

export default router;
