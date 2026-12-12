import { Router } from "express";
import { apiLimiter } from "../middleware/rateLimiter.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { authMiddleware } from "../middleware/auth.js";
import { addCalendarEvent, toggleReminder, updateProfile } from "../controllers/user.controller.js";

const router = Router();

router.use(apiLimiter, authMiddleware, requireDatabase);

router.put("/profile", updateProfile);
router.post("/calendar/events", addCalendarEvent);
router.put("/calendar/reminders/:id", toggleReminder);

export default router;
