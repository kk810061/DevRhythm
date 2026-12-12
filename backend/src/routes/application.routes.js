import { Router } from "express";
import { authMiddleware } from "../middleware/auth.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { apiLimiter } from "../middleware/rateLimiter.js";
import {
  getApplications,
  createApplication,
  updateApplication,
  deleteApplication,
} from "../controllers/application.controller.js";

const router = Router();

const guards = [apiLimiter, authMiddleware, requireDatabase];

router.get("/applications", ...guards, getApplications);
router.post("/applications", ...guards, createApplication);
router.patch("/applications/:id", ...guards, updateApplication);
router.put("/applications/:id", ...guards, updateApplication);
router.delete("/applications/:id", ...guards, deleteApplication);

export default router;
