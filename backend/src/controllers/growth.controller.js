import { GrowthLog } from "../models/GrowthLog.js";
import { User } from "../models/User.js";
import { applyActivity, presentGrowth, todayKey } from "../utils/growth.js";

const VALID_PLATFORMS = ["LeetCode", "Codeforces", "CodeChef", "GeeksforGeeks", "GitHub"];

export async function createLog(req, res) {
  try {
    const { platform, problemsSolved, notes, dailyChallenge } = req.body || {};

    if (!platform || !VALID_PLATFORMS.includes(platform)) {
      return res.status(400).json({ error: "Invalid or unsupported platform." });
    }

    const count = parseInt(problemsSolved, 10);
    if (isNaN(count) || count < 1 || count > 50) {
      return res.status(400).json({ error: "Problems or items count must be between 1 and 50." });
    }

    if (notes !== undefined && (typeof notes !== "string" || notes.length > 500)) {
      return res.status(400).json({ error: "Notes must be text of at most 500 characters." });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const today = todayKey();
    if (dailyChallenge === true && user.growth?.dailyChallengeDate === today) {
      return res.status(409).json({ error: "Today's challenge is already marked as solved." });
    }

    const log = await GrowthLog.create({
      userId: req.user.id,
      date: today,
      platform,
      problemsSolved: count,
      notes: typeof notes === "string" ? notes.trim() : "",
    });

    user.growth = applyActivity(user.growth, count, { today, dailyChallenge: dailyChallenge === true });
    await user.save();

    res.status(201).json({
      message: "Coding activity recorded successfully.",
      log,
      growth: presentGrowth(user.growth, today),
    });
  } catch (err) {
    console.error("Growth log error:", err);
    res.status(500).json({ error: "Failed to save coding activity log." });
  }
}

export async function getLogs(req, res) {
  try {
    const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const logs = await GrowthLog.find({ userId: req.user.id, date: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(2000);

    res.json({ logs });
  } catch (err) {
    console.error("Fetch growth logs error:", err);
    res.status(500).json({ error: "Failed to fetch activity logs." });
  }
}

export async function updateSettings(req, res) {
  try {
    const goal = parseInt(req.body?.dailyGoal, 10);
    if (isNaN(goal) || goal < 1 || goal > 100) {
      return res.status(400).json({ error: "Daily goal must be between 1 and 100." });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { "growth.dailyGoal": goal } },
      { new: true, runValidators: true },
    );
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    res.json({ growth: presentGrowth(user.growth) });
  } catch (err) {
    console.error("Growth settings error:", err);
    res.status(500).json({ error: "Failed to update the daily goal." });
  }
}
