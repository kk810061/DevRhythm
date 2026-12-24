// Daily caps on AI summaries. Kept in MongoDB because serverless instances don't share memory.
import { AI_SITE_DAILY_LIMIT, AI_USER_DAILY_LIMIT } from "../config/env.js";
import { AiUsage } from "../models/AiUsage.js";
import { todayKey } from "../utils/growth.js";

const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

async function add(id, amount) {
  const update = () => AiUsage.findOneAndUpdate(
    { _id: id },
    { $inc: { count: amount }, $setOnInsert: { expiresAt: new Date(Date.now() + KEEP_MS) } },
    { upsert: true, new: true },
  );
  try {
    return (await update()).count;
  } catch (err) {
    // Two first calls of the day can both try to insert; the loser retries as an update.
    if (err?.code !== 11000) throw err;
    return (await update()).count;
  }
}

/**
 * Counts one summary against the user and the site before it is made.
 * Returns { ok: true, release } or { ok: false, scope: "user" | "site" }.
 * Call `release` if the AI call fails, so failures don't use up the allowance.
 */
export async function reserveAiCall(userId, day = todayKey()) {
  const userKey = `${userId}:${day}`;
  const siteKey = `site:${day}`;

  if (await add(userKey, 1) > AI_USER_DAILY_LIMIT) {
    await add(userKey, -1);
    return { ok: false, scope: "user" };
  }
  if (await add(siteKey, 1) > AI_SITE_DAILY_LIMIT) {
    await Promise.all([add(siteKey, -1), add(userKey, -1)]);
    return { ok: false, scope: "site" };
  }
  return {
    ok: true,
    release: async () => {
      await Promise.all([add(siteKey, -1), add(userKey, -1)]);
    },
  };
}
