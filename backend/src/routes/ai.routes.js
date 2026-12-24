import { Router } from "express";
import { apiLimiter } from "../middleware/rateLimiter.js";
import { authMiddleware } from "../middleware/auth.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { createInsights, getInsights } from "../controllers/ai.controller.js";

const router = Router();

router.use(apiLimiter, authMiddleware, requireDatabase);

router.get("/insights", getInsights);
router.post("/insights", createInsights);

export default router;
