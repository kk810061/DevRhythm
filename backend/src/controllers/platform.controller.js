import { getCodeChefProfile } from "../services/codechefService.js";
import { getGfgProfile, getGfgProblemOfTheDay } from "../services/gfgService.js";
import { getLeetCodeProfile, getLeetCodeDailyChallenge } from "../services/leetcodeService.js";
import { getGitHubProfile } from "../services/githubService.js";
import { getCodeforcesProfile } from "../services/codeforcesService.js";
import {
  getLeetCodeDetails,
  getCodeforcesDetails,
  getCodeChefDetails,
  getGfgDetails,
  getGitHubDetails,
  getCombinedActivity,
} from "../services/platformDetailsService.js";

const ACTIVITY_HANDLE = /^[A-Za-z0-9_.-]{1,40}$/;

/** GET /api/platforms/activity?leetcode=..&codeforces=..&codechef=..&gfg=..&github=.. */
export const getActivity = async (req, res) => {
  const pick = (...keys) => keys.map((k) => req.query[k]).find((v) => typeof v === "string" && v.trim()) || "";
  const handles = {
    leetcode: pick("leetcode"),
    codeforces: pick("codeforces"),
    codechef: pick("codechef"),
    geeksforgeeks: pick("gfg", "geeksforgeeks"),
    github: pick("github"),
  };
  const bad = Object.entries(handles).find(([, h]) => h && !ACTIVITY_HANDLE.test(h.trim()));
  if (bad) return res.status(400).json({ success: false, error: `Invalid ${bad[0]} handle.` });
  if (!Object.values(handles).some(Boolean)) {
    return res.status(400).json({ success: false, error: "Connect at least one platform handle." });
  }
  try {
    res.json(await getCombinedActivity(handles, { forceRefresh: req.query.force === "true" }));
  } catch (err) {
    console.error("Combined activity error:", err);
    res.status(500).json({ success: false, error: "Failed to build combined activity." });
  }
};

function createPlatformHandler(fetchProfile, platformName) {
  return async (req, res) => {
    try {
      const { handle } = req.params;
      const forceRefresh = req.query.force === "true";
      const profileData = await fetchProfile(handle, { forceRefresh });

      if (!profileData.success) {
        const isNotFound = profileData.error && profileData.error.toLowerCase().includes("not found");
        return res.status(isNotFound ? 404 : 400).json(profileData);
      }

      res.json(profileData);
    } catch (err) {
      console.error(`${platformName} profile retrieval error:`, err);
      res.status(500).json({ success: false, error: `Failed to fetch ${platformName} statistics.` });
    }
  };
}

export const getCodeChef = createPlatformHandler(getCodeChefProfile, "CodeChef");

export const getGfg = createPlatformHandler(getGfgProfile, "GeeksforGeeks");

export const getLeetCode = createPlatformHandler(getLeetCodeProfile, "LeetCode");

export const getGitHub = createPlatformHandler(getGitHubProfile, "GitHub");

export const getCodeforces = createPlatformHandler(getCodeforcesProfile, "Codeforces");

export const getLeetCodeDetail = createPlatformHandler(getLeetCodeDetails, "LeetCode");
export const getCodeforcesDetail = createPlatformHandler(getCodeforcesDetails, "Codeforces");
export const getCodeChefDetail = createPlatformHandler(getCodeChefDetails, "CodeChef");
export const getGfgDetail = createPlatformHandler(getGfgDetails, "GeeksforGeeks");
export const getGitHubDetail = createPlatformHandler(getGitHubDetails, "GitHub");

/** GET /api/platforms/daily-challenge */
export const getDailyChallenge = async (_req, res) => {
  try {
    const result = await getLeetCodeDailyChallenge();
    if (!result.success) {
      return res.status(502).json(result);
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
};

/** GET /api/platforms/daily-challenge/gfg */
export const getGfgDailyChallenge = async (_req, res) => {
  try {
    const result = await getGfgProblemOfTheDay();
    return res.status(result.success ? 200 : 502).json(result);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
};
