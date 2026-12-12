import { Router } from "express";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { getOpportunities, getOpportunityById } from "../controllers/opportunity.controller.js";

const router = Router();

router.get("/opportunities", requireDatabase, getOpportunities);
router.get("/opportunities/:id", requireDatabase, getOpportunityById);

export default router;
