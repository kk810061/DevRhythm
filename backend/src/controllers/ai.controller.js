import { createHash } from "node:crypto";
import { AiInsight } from "../models/AiInsight.js";
import { User } from "../models/User.js";
import { reserveAiCall } from "../services/aiQuota.js";
import { isAiConfigured, writeWeekSummary } from "../services/aiService.js";
import { DETAIL_LOADERS } from "../services/platformDetailsService.js";
import { ApiError } from "../utils/ApiError.js";
import { buildWeekSnapshot } from "../utils/weekSnapshot.js";

const FEATURE = "week";
const PLATFORM_TIMEOUT_MS = 15_000;

const present = (doc) => (doc ? { ...doc.result, generatedAt: doc.generatedAt } : null);

function connectedHandles(user) {
  const h = user.platformHandles || {};
  const handles = {
    leetcode: h.leetcode,
    codeforces: h.codeforces,
    codechef: h.codechef,
    geeksforgeeks: h.geeksforgeeks || h.gfg,
    github: h.github,
  };
  return Object.entries(handles).map(([id, handle]) => [id, (handle || "").trim()]).filter(([, handle]) => handle);
}

// One slow or failing platform is reported as unavailable instead of holding up the rest.
async function loadDetails(platform, handle) {
  let timer;
  const tooSlow = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ success: false }), PLATFORM_TIMEOUT_MS);
  });
  try {
    return await Promise.race([DETAIL_LOADERS[platform](handle), tooSlow]);
  } catch {
    return { success: false };
  } finally {
    clearTimeout(timer);
  }
}

/** GET /api/ai/insights: the saved summary, if any. Never calls the AI. */
export async function getInsights(req, res, next) {
  try {
    const saved = await AiInsight.findOne({ userId: req.user.id, feature: FEATURE });
    res.json({ success: true, configured: isAiConfigured(), insight: present(saved) });
  } catch (err) {
    next(err);
  }
}

/** POST /api/ai/insights: writes a new summary, or returns the saved one if the stats haven't changed. */
export async function createInsights(req, res, next) {
  try {
    if (!isAiConfigured()) throw new ApiError(503, "AI Coach isn't set up on this server yet.");

    const user = await User.findById(req.user.id);
    if (!user) throw new ApiError(404, "User not found.");

    const handles = connectedHandles(user);
    if (!handles.length) throw new ApiError(400, "Connect at least one platform first.");

    const details = Object.fromEntries(
      await Promise.all(handles.map(async ([id, handle]) => [id, await loadDetails(id, handle)])),
    );
    const snapshot = buildWeekSnapshot(details, { dailyGoal: user.growth?.dailyGoal });
    if (!Object.keys(snapshot.platforms).length) {
      throw new ApiError(502, "None of your platforms could be reached. Please try again shortly.");
    }

    const inputHash = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
    const saved = await AiInsight.findOne({ userId: user._id, feature: FEATURE });
    if (saved?.inputHash === inputHash) {
      return res.json({ success: true, configured: true, insight: present(saved), unchanged: true });
    }

    const reservation = await reserveAiCall(user._id);
    if (!reservation.ok) {
      throw new ApiError(429, reservation.scope === "user"
        ? "You've used today's AI summaries. You can write a new one tomorrow."
        : "AI Coach has reached its limit for today. Please try again tomorrow.");
    }

    let written;
    try {
      written = await writeWeekSummary(snapshot);
    } catch (err) {
      await reservation.release().catch((e) => console.error("Could not release an AI call:", e));
      throw err;
    }

    const { totals, solvedFrom, solvedUnknown, unavailable, hidden, weekStart, weekEnd } = snapshot;
    const insight = await AiInsight.findOneAndUpdate(
      { userId: user._id, feature: FEATURE },
      { $set: { inputHash, result: { ...written, totals, solvedFrom, solvedUnknown, unavailable, hidden, weekStart, weekEnd }, generatedAt: new Date() } },
      { upsert: true, new: true },
    );
    return res.json({ success: true, configured: true, insight: present(insight) });
  } catch (err) {
    return next(err);
  }
}
