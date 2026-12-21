/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  checkSession,
  fetchHealth,
  loginUser,
  logoutUser,
  registerUser,
  updateProfileRemote,
} from "../services/authService.js";
import {
  clearLegacyBrowserData,
  getStoredToken,
  getStoredUser,
  onConnectionIssue,
  saveStoredUser,
} from "../services/apiClient.js";
import {
  addCalendarEventRemote,
  fetchGrowthLogs,
  toggleReminderRemote,
  updateDailyGoal,
} from "../services/growthService.js";
import { fetchLiveCodeChefStats } from "../services/codechefService.js";
import { fetchGfgDailyChallenge, fetchLiveGfgStats } from "../services/gfgService.js";
import { fetchLiveLeetCodeStats, fetchDailyChallenge } from "../services/leetcodeService.js";
import { fetchLiveGitHubStats } from "../services/githubService.js";
import { fetchLiveCodeforcesStats } from "../services/codeforcesService.js";
import { fetchLiveContests } from "../services/contestClientService.js";
import { fetchCombinedActivity } from "../services/platformDetailsService.js";

const AppContext = createContext(undefined);

const SIGN_IN_REQUIRED = "Sign in to save your data.";

// Set when an account is created and cleared once the "connect your platforms" card is
// finished or skipped. Kept per account, so reloading before then still shows the card.
const connectPlatformsKey = (userId) => `devrhythm_connect_platforms_${userId}`;

function readConnectPlatformsPending(userId) {
  if (!userId) return false;
  try {
    return localStorage.getItem(connectPlatformsKey(userId)) === "pending";
  } catch {
    return false;
  }
}

function writeConnectPlatformsPending(userId, pending) {
  if (!userId) return;
  try {
    if (pending) localStorage.setItem(connectPlatformsKey(userId), "pending");
    else localStorage.removeItem(connectPlatformsKey(userId));
  } catch {
    // Storage blocked: the card then shows only until this tab reloads.
  }
}

function getPlatformSyncTime(data) {
  const timestamp = data?.syncedAt || data?.updatedAt;
  const parsed = timestamp ? new Date(timestamp) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return safeDate.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
}

function getPageFromUrl() {
  if (typeof window === "undefined") return "overview";
  const path = window.location.pathname.replace(/^\/+|\/+$/g, "").toLowerCase();
  if (!path) return "overview";
  if (path === "settings") {
    window.history.replaceState({ page: "profile" }, "", "/profile");
    return "profile";
  }
  const validPages = ["overview", "platforms", "calendar", "profile", "auth"];
  return validPages.includes(path) ? path : "404";
}

const EMPTY_PROFILE = {
  name: "",
  email: "",
  university: "",
  degree: "",
  gradYear: "",
  skills: [],
  platformHandles: { leetcode: "", codeforces: "", codechef: "", geeksforgeeks: "", gfg: "", github: "" },
  profileImage: "",
};

// Everything starts empty: numbers appear only once the server or a platform returns them.
const EMPTY_GROWTH_STATS = {
  dailyGoal: 2,
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDate: null,
  todayCompletedCount: 0,
  dailyChallengeCompleted: false,
  streakAtRisk: true,
  totalProblemsSolved: 0,
  leetcode: {},
  codeforces: {},
  codechef: {},
  gfg: {},
  geeksforgeeks: {},
  github: {},
  monthlyActivity: [],
  annualActivity: [],
  recentLogs: [],
  // Cumulative calendar summed across all connected platforms (from /api/platforms/activity).
  platformActivity: [],
  platformActivityError: null,
  platformActivitySources: {},
  // Activity the user logged in DevRhythm itself, with its platform.
  loggedEvents: [],
};

function profileFromUser(user) {
  if (!user) return EMPTY_PROFILE;
  return {
    name: user.name || "",
    email: user.email || "",
    university: user.university || "",
    degree: user.degree || "",
    gradYear: user.gradYear || "",
    skills: user.skills || [],
    platformHandles: { ...EMPTY_PROFILE.platformHandles, ...(user.platformHandles || {}) },
    profileImage: user.profileImage || "",
  };
}

// Helpers to merge live platform submissions and activity events into the rolling 30-day and 365-day activity
function mergeLiveEventsIntoMonthlyActivity(currentMonthly = [], incomingEvents = []) {
  const today = new Date().toISOString().split("T")[0];
  const activityByDate = new Map(
    (currentMonthly || []).map((day) => [day.date, {
      count: Number(day.count) || 0,
      problemCount: Number(day.problemCount ?? day.count) || 0,
    }]),
  );

  for (const event of incomingEvents) {
    if (!event || !event.date) continue;
    const dateKey = String(event.date).slice(0, 10);
    const count = Number(event.problemsSolved) || 1;
    const existing = activityByDate.get(dateKey) || { count: 0, problemCount: 0 };
    existing.count += count;
    if (event.platform !== "GitHub") {
      existing.problemCount += count;
    }
    activityByDate.set(dateKey, existing);
  }

  return Array.from({ length: 30 }, (_, index) => {
    const date = new Date(`${today}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() - (29 - index));
    const dateKey = date.toISOString().slice(0, 10);
    const dayData = activityByDate.get(dateKey) || { count: 0, problemCount: 0 };
    const level = dayData.count >= 5 ? 3 : dayData.count >= 3 ? 2 : dayData.count >= 1 ? 1 : 0;
    return {
      date: dateKey,
      day: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(date),
      count: dayData.count,
      problemCount: dayData.problemCount,
      level,
    };
  });
}

function mergeLiveEventsIntoAnnualActivity(currentAnnual = [], incomingEvents = []) {
  const today = new Date().toISOString().split("T")[0];
  const activityByDate = new Map(
    (currentAnnual || []).map((day) => [day.date, {
      count: Number(day.count) || 0,
      problemCount: Number(day.problemCount ?? day.count) || 0,
    }]),
  );

  for (const event of incomingEvents) {
    if (!event || !event.date) continue;
    const dateKey = String(event.date).slice(0, 10);
    const count = Number(event.problemsSolved) || 1;
    const existing = activityByDate.get(dateKey) || { count: 0, problemCount: 0 };
    existing.count += count;
    if (event.platform !== "GitHub") {
      existing.problemCount += count;
    }
    activityByDate.set(dateKey, existing);
  }

  return Array.from({ length: 365 }, (_, index) => {
    const date = new Date(`${today}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() - (364 - index));
    const dateKey = date.toISOString().slice(0, 10);
    const dayData = activityByDate.get(dateKey) || { count: 0, problemCount: 0 };
    const level = dayData.count >= 5 ? 3 : dayData.count >= 3 ? 2 : dayData.count >= 1 ? 1 : 0;
    return {
      date: dateKey,
      day: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(date),
      count: dayData.count,
      problemCount: dayData.problemCount,
      level,
    };
  });
}

export function AppProvider({ children }) {
  const [activePage, setActivePageState] = useState(() => getPageFromUrl());

  // `search` (e.g. "?tab=github") lets a link open a page in a particular state.
  const setActivePage = (page, { search = "" } = {}) => {
    try {
      if (typeof window !== "undefined") {
        const targetUrl = `${page === "overview" ? "/" : `/${page}`}${search}`;
        if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
          window.history.pushState({ page }, "", targetUrl);
        }
      }
    } catch (e) {
      console.warn("Failed to update history state:", e);
    }
    // Update the URL first so the page reads its query string when it mounts.
    setActivePageState(page);
    setNavigationCount((n) => n + 1);
  };

  // Moving to another page starts it at the top; otherwise the new page opens at the
  // scroll depth of the old one (the platform cards sit low on the Overview page).
  // Back and forward are left to the browser's own scroll restoration.
  const [navigationCount, setNavigationCount] = useState(0);
  useLayoutEffect(() => {
    if (navigationCount) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [navigationCount]);

  useEffect(() => {
    const handlePopState = () => {
      setActivePageState(getPageFromUrl());
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // A reload starts from the account saved at the last sign-in, so the page looks signed in
  // straight away; restoreSession then replaces it with the server's copy, or signs out.
  const [savedUser] = useState(() => getStoredUser());
  const [user, setUser] = useState(savedUser);
  const [isSessionLoading, setIsSessionLoading] = useState(() => Boolean(getStoredToken()) && !savedUser);
  const [connection, setConnection] = useState({ api: "checking", database: null });
  const [actionError, setActionError] = useState("");
  const syncAllPlatformsRef = useRef(null);
  const [authReturnPage, setAuthReturnPage] = useState("overview");
  const openAuthPage = () => {
    setAuthReturnPage(activePage === "auth" ? "overview" : activePage);
    setActivePage("auth");
  };
  const closeAuthPage = () => setActivePage(authReturnPage);

  const [profile, setProfile] = useState(() => profileFromUser(savedUser));
  const [isConnectingPlatforms, setIsConnectingPlatforms] = useState(() => readConnectPlatformsPending(savedUser?._id));
  const [growthStats, setGrowthStats] = useState(() => ({ ...EMPTY_GROWTH_STATS, ...(savedUser?.growth || {}) }));
  const [contests, setContests] = useState([]);
  const [contestsError, setContestsError] = useState("");
  const [isContestsLoading, setIsContestsLoading] = useState(true);
  const [customEvents, setCustomEvents] = useState(() =>
    Array.isArray(savedUser?.calendar?.events) ? savedUser.calendar.events : []);
  const [reminderIds, setReminderIds] = useState(() =>
    Array.isArray(savedUser?.calendar?.reminderIds) ? savedUser.calendar.reminderIds : []);
  // Today's problem on each platform that publishes one: { data, error, loading } per platform id.
  const [dailyChallenges, setDailyChallenges] = useState({
    leetcode: { data: null, error: "", loading: true },
    geeksforgeeks: { data: null, error: "", loading: true },
  });

  // Runs `action` and reports a failure to the user instead of hiding it. Forms pass
  // `rethrow` so they can stay open; other callers get `undefined` back on failure.
  const runAction = async (action, { rethrow = false } = {}) => {
    try {
      setActionError("");
      return await action();
    } catch (err) {
      setActionError(err?.message || "Something went wrong. Please try again.");
      if (rethrow) throw err;
      return undefined;
    }
  };

  const requireUser = () => {
    if (user) return;
    openAuthPage();
    const err = new Error(SIGN_IN_REQUIRED);
    setActionError(err.message);
    throw err;
  };

  const applyGrowth = (growth) => {
    if (!growth) return;
    setGrowthStats((prev) => ({ ...prev, ...growth }));
  };

  const applyCalendar = (calendar) => {
    if (!calendar) return;
    setCustomEvents(Array.isArray(calendar.events) ? calendar.events : []);
    setReminderIds(Array.isArray(calendar.reminderIds) ? calendar.reminderIds : []);
  };

  const refreshLiveContests = async (force = false) => {
    setIsContestsLoading(true);
    try {
      setContests(await fetchLiveContests({ force }));
      setContestsError("");
    } catch (err) {
      setContestsError(err.message);
    } finally {
      setIsContestsLoading(false);
    }
  };

  const DAILY_CHALLENGE_SOURCES = { leetcode: fetchDailyChallenge, geeksforgeeks: fetchGfgDailyChallenge };

  // Reloads one platform's daily problem, or all of them when no id is given.
  const refreshDailyChallenge = (id) => {
    const ids = id ? [id] : Object.keys(DAILY_CHALLENGE_SOURCES);
    return Promise.all(
      ids.map(async (key) => {
        setDailyChallenges((prev) => ({ ...prev, [key]: { ...prev[key], loading: true } }));
        let next;
        try {
          const res = await DAILY_CHALLENGE_SOURCES[key]();
          next = res?.success && res.data
            ? { data: res.data, error: "", loading: false }
            : { data: null, error: res?.error || "Today's problem is unavailable right now.", loading: false };
        } catch (err) {
          next = { data: null, error: err.message, loading: false };
        }
        setDailyChallenges((prev) => ({ ...prev, [key]: next }));
      }),
    );
  };

  const loadGrowthLogs = async () => {
    try {
      const logs = await fetchGrowthLogs();
      const events = logs.map((log) => ({
        date: String(log.date).slice(0, 10),
        platform: log.platform,
        problemsSolved: Number(log.problemsSolved) || 1,
        difficulty: "",
        category: "Logged activity",
        notes: log.notes || `Logged ${log.problemsSolved} on ${log.platform}`,
      }));
      setGrowthStats((prev) => ({
        ...prev,
        monthlyActivity: mergeLiveEventsIntoMonthlyActivity(prev.monthlyActivity, events),
        annualActivity: mergeLiveEventsIntoAnnualActivity(prev.annualActivity, events),
        loggedEvents: [...events, ...(prev.loggedEvents || [])],
        recentLogs: [...events, ...(prev.recentLogs || [])].slice(0, 20),
      }));
    } catch (err) {
      setActionError(`Could not load your logged activity: ${err.message}`);
    }
  };

  // Puts a signed-in user's server data into state, then fetches everything that depends on it.
  const startUserSession = (sessionUser) => {
    saveStoredUser(sessionUser);
    setUser(sessionUser);
    setProfile(profileFromUser(sessionUser));
    setIsConnectingPlatforms(readConnectPlatformsPending(sessionUser._id));
    setGrowthStats({ ...EMPTY_GROWTH_STATS, ...(sessionUser.growth || {}) });
    applyCalendar(sessionUser.calendar);
    loadGrowthLogs();
    const handles = sessionUser.platformHandles;
    if (handles && Object.values(handles).some(Boolean)) {
      setTimeout(() => syncAllPlatformsRef.current?.(handles)?.catch(() => {}), 0);
    }
  };

  const resetUserState = () => {
    setUser(null);
    setProfile(EMPTY_PROFILE);
    setIsConnectingPlatforms(false);
    setGrowthStats(EMPTY_GROWTH_STATS);
    setCustomEvents([]);
    setReminderIds([]);
  };

  const restoreSession = async () => {
    if (!getStoredToken()) {
      setIsSessionLoading(false);
      return;
    }
    // With a saved account already on screen there is nothing to wait for.
    setIsSessionLoading(!getStoredUser());
    const result = await checkSession();
    if (result.user) {
      startUserSession(result.user);
    } else if (!result.error) {
      // The server rejected the token (expired or account gone): checkSession cleared it.
      resetUserState();
    } else {
      setActionError(`Could not restore your session: ${result.error.message}`);
    }
    setIsSessionLoading(false);
  };

  const recheckConnection = async () => {
    try {
      const health = await fetchHealth();
      const next = { api: "online", database: Boolean(health.database) };
      setConnection(next);
      return next;
    } catch {
      const next = { api: "offline", database: null };
      setConnection(next);
      return next;
    }
  };

  // Retry button: check the server again and reload whatever failed.
  const retryConnection = async () => {
    const next = await recheckConnection();
    if (next.api !== "online") return;
    if (contestsError || contests.length === 0) refreshLiveContests();
    if (Object.values(dailyChallenges).some((c) => c.error || !c.data)) refreshDailyChallenge();
    if (next.database && !user && getStoredToken()) restoreSession();
  };

  useEffect(() => {
    clearLegacyBrowserData();
    const stopListening = onConnectionIssue((kind) => {
      setConnection((prev) =>
        kind === "offline" ? { api: "offline", database: null } : { ...prev, api: "online", database: false },
      );
    });

    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      recheckConnection();
      restoreSession();
      refreshLiveContests();
      refreshDailyChallenge();
    })();

    return () => {
      cancelled = true;
      stopListening();
    };
    // Runs once on start-up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email, password) => {
    const data = await loginUser(email, password);
    if (data.user) startUserSession(data.user);
    return data;
  };

  const register = async (userData) => {
    const data = await registerUser(userData);
    if (data.user) {
      writeConnectPlatformsPending(data.user._id, true);
      startUserSession(data.user);
    }
    return data;
  };

  // Closes the first-run "connect your platforms" card (saved or skipped) and opens the home page.
  const finishConnectingPlatforms = () => {
    writeConnectPlatformsPending(user?._id, false);
    setIsConnectingPlatforms(false);
    setActivePage("overview");
  };

  const logout = async () => {
    const logoutRequest = logoutUser();
    resetUserState();
    setActivePage("overview");
    await logoutRequest;
  };

  const updateProfile = (updated) => runAction(async () => {
    requireUser();
    const next = { ...profile, ...updated };
    const updatedUser = await updateProfileRemote(next);
    saveStoredUser(updatedUser);
    setUser(updatedUser);
    setProfile(profileFromUser(updatedUser));
    const handles = updated.platformHandles || updatedUser?.platformHandles;
    if (handles && Object.values(handles).some(Boolean)) {
      syncAllPlatformsRef.current?.(handles)?.catch(() => {});
    }
    return updatedUser;
  }, { rethrow: true });

  const setDailyGoal = (goal) => runAction(async () => {
    requireUser();
    const target = Math.max(1, parseInt(goal, 10) || 1);
    applyGrowth(await updateDailyGoal(target));
  });

  const syncCodeChefData = async (handleToUse, options = { force: true }) => {
    const handle = handleToUse || profile.platformHandles?.codechef;
    if (!handle) {
      return { success: false, error: "No CodeChef handle configured." };
    }

    setGrowthStats((prev) => ({
      ...prev,
      codechef: {
        ...(prev.codechef?.handle?.toLowerCase() === handle.toLowerCase() ? prev.codechef : {}),
        loading: true,
        error: null,
      },
    }));

    const result = await fetchLiveCodeChefStats(handle, options);

    if (result.success && result.data) {
      const live = result.data;
      setGrowthStats((prev) => {
        const currentCodeChef = prev.codechef?.handle?.toLowerCase() === handle.toLowerCase() ? prev.codechef : {};
        const prevSolved = currentCodeChef.solved ?? 0;
        const liveSolved = typeof live.problemsSolved === "number" ? live.problemsSolved : (currentCodeChef.solved ?? null);
        const diffSolved = liveSolved == null ? 0 : liveSolved - prevSolved;
        const isFirstSync = !currentCodeChef.solved;
        const incrementalDaily = isFirstSync ? 1 : Math.min(Math.max(0, diffSolved), 5);

        const currentLogs = prev.recentLogs || [];
        const ccLog = {
          date: new Date().toISOString().split("T")[0],
          platform: "CodeChef",
          problemsSolved: incrementalDaily,
          difficulty: live.division || "Medium",
          category: "Contest Division",
            notes: `Synced CodeChef rating ${live.rating ?? "—"} (${live.stars || "—"}, ${live.division || "—"})`,
        };
        const incomingLogs = diffSolved <= 0 || currentLogs.some((l) => l.notes === ccLog.notes && l.date === ccLog.date)
          ? []
          : [ccLog];

        const updatedMonthly = prev.monthlyActivity;
        const updatedAnnual = prev.annualActivity;
        const nextSolved = typeof live.problemsSolved === "number" ? live.problemsSolved : (currentCodeChef.solved ?? 0);
        const totalSolved =
          (Number(prev.leetcode?.solved) || 0) +
          (Number(prev.codeforces?.solved) || 0) +
          (Number(nextSolved) || 0) +
          (Number(prev.geeksforgeeks?.solved || prev.gfg?.solved) || 0);

        return {
          ...prev,
          totalProblemsSolved: totalSolved,
          monthlyActivity: updatedMonthly,
          annualActivity: updatedAnnual,
          codechef: {
            ...currentCodeChef,
            handle: live.handle || handle,
            rating: typeof live.rating === "number" ? live.rating : (currentCodeChef.rating ?? null),
            highestRating: typeof live.highestRating === "number" ? live.highestRating : (currentCodeChef.highestRating ?? null),
            stars: live.stars ?? currentCodeChef.stars ?? null,
            starsCount: typeof live.starsCount === "number" ? live.starsCount : (currentCodeChef.starsCount ?? null),
            division: live.division || currentCodeChef.division || null,
            globalRank: live.globalRank ?? currentCodeChef.globalRank ?? null,
            countryRank: live.countryRank ?? currentCodeChef.countryRank ?? null,
            solved: liveSolved,
            name: live.name || currentCodeChef.name,
            lastSynced: getPlatformSyncTime(live),
            loading: false,
            error: null,
          },
          recentLogs: [...incomingLogs, ...currentLogs].slice(0, 20),
        };
      });
      return { success: true, data: result.data };
    } else {
      setGrowthStats((prev) => ({
        ...prev,
        codechef: {
          ...(prev.codechef?.handle?.toLowerCase() === handle.toLowerCase() ? prev.codechef : {}),
          loading: false,
          error: result.error || "Failed to sync CodeChef statistics.",
        },
      }));
      return { success: false, error: result.error };
    }
  };

  const syncGfgData = async (handleToUse, options = { force: true }) => {
    const handle = handleToUse || profile.platformHandles?.gfg || profile.platformHandles?.geeksforgeeks;
    if (!handle) {
      return { success: false, error: "No GeeksforGeeks handle configured." };
    }

    setGrowthStats((prev) => {
      const currentGfg = prev.geeksforgeeks || prev.gfg || {};
      const matchedGfg = currentGfg?.handle?.toLowerCase() === handle.toLowerCase() ? currentGfg : {};
      const loadingState = {
        ...matchedGfg,
        loading: true,
        error: null,
      };
      return {
        ...prev,
        gfg: loadingState,
        geeksforgeeks: loadingState,
      };
    });

    const result = await fetchLiveGfgStats(handle, options);

    if (result.success && result.data) {
      const live = result.data;
      setGrowthStats((prev) => {
        const storedGfg = prev.geeksforgeeks || prev.gfg;
        const currentGfg = storedGfg?.handle?.toLowerCase() === handle.toLowerCase() ? storedGfg : {};
        const liveSolved = typeof live.problemsSolved === "number" ? live.problemsSolved : (currentGfg.solved ?? null);
        const updatedGfg = {
          ...currentGfg,
          handle: live.handle || handle,
          score: typeof live.score === "number" ? live.score : (currentGfg.score ?? null),
          monthlyScore: typeof live.monthlyScore === "number" ? live.monthlyScore : (currentGfg.monthlyScore ?? null),
          solved: liveSolved,
          instituteRank: live.instituteRank ?? currentGfg.instituteRank ?? null,
          instituteName: live.instituteName || currentGfg.instituteName || null,
          currentStreak: typeof live.currentStreak === "number" ? live.currentStreak : (currentGfg.currentStreak ?? null),
          longestStreak: typeof live.longestStreak === "number" ? live.longestStreak : (currentGfg.longestStreak ?? null),
          easy: live.difficultyBreakdown?.easy ?? currentGfg.easy ?? null,
          medium: live.difficultyBreakdown?.medium ?? currentGfg.medium ?? null,
          hard: live.difficultyBreakdown?.hard ?? currentGfg.hard ?? null,
          recentSubmissions: live.recentSubmissions || currentGfg.recentSubmissions,
          lastSynced: getPlatformSyncTime(live),
          loading: false,
          error: null,
        };

        const currentLogs = prev.recentLogs || [];
        const incomingLogs = (live.recentSubmissions || []).slice(0, 5).map((pTitle) => ({
          date: new Date().toISOString().split("T")[0],
          platform: "GeeksforGeeks",
          problemsSolved: 1,
          difficulty: "Medium",
          category: "Practice Problem",
          notes: `Solved "${pTitle}" on GeeksforGeeks`,
        })).filter((inc) => {
          return !currentLogs.some((exist) => exist.notes === inc.notes && exist.date === inc.date);
        });

        const updatedMonthly = prev.monthlyActivity;
        const updatedAnnual = prev.annualActivity;
        const nextSolved = typeof live.problemsSolved === "number" ? live.problemsSolved : (currentGfg.solved ?? 0);
        const totalSolved =
          (Number(prev.leetcode?.solved) || 0) +
          (Number(prev.codeforces?.solved) || 0) +
          (Number(prev.codechef?.solved) || 0) +
          (Number(nextSolved) || 0);

        return {
          ...prev,
          totalProblemsSolved: totalSolved,
          monthlyActivity: updatedMonthly,
          annualActivity: updatedAnnual,
          gfg: updatedGfg,
          geeksforgeeks: updatedGfg,
          recentLogs: [...incomingLogs, ...currentLogs].slice(0, 20),
        };
      });
      return { success: true, data: result.data };
    } else {
      setGrowthStats((prev) => {
        const storedGfg = prev.geeksforgeeks || prev.gfg;
        const currentGfg = storedGfg?.handle?.toLowerCase() === handle.toLowerCase() ? storedGfg : {};
        const errorState = {
          ...currentGfg,
          loading: false,
          error: result.error || "Failed to sync GeeksforGeeks statistics.",
        };
        return {
          ...prev,
          gfg: errorState,
          geeksforgeeks: errorState,
        };
      });
      return { success: false, error: result.error };
    }
  };

  const syncLeetCodeData = async (handleToUse, options = { force: true }) => {
    const handle = handleToUse || profile.platformHandles?.leetcode;
    if (!handle) {
      return { success: false, error: "No LeetCode handle configured." };
    }

    setGrowthStats((prev) => ({
      ...prev,
      leetcode: {
        ...(prev.leetcode?.handle?.toLowerCase() === handle.toLowerCase() ? prev.leetcode : {}),
        loading: true,
        error: null,
      },
    }));

    const result = await fetchLiveLeetCodeStats(handle, options);

    if (result.success && result.data) {
      const live = result.data;
      setGrowthStats((prev) => {
        const currentLC = prev.leetcode?.handle?.toLowerCase() === handle.toLowerCase() ? prev.leetcode : {};
        const liveSolved = typeof live.solved === "number" ? live.solved : (currentLC.solved ?? 0);

        const updatedLC = {
          ...currentLC,
          handle: live.handle || handle,
          solved: liveSolved,
          easy: typeof live.easy === "number" ? live.easy : (currentLC.easy ?? null),
          medium: typeof live.medium === "number" ? live.medium : (currentLC.medium ?? null),
          hard: typeof live.hard === "number" ? live.hard : (currentLC.hard ?? null),
          ranking: live.ranking ?? currentLC.ranking ?? null,
          name: live.name || currentLC.name,
          avatar: live.avatar || currentLC.avatar,
          contestRating: live.contestRating ?? currentLC.contestRating,
          contestRank: live.contestRank ?? currentLC.contestRank,
          contestBadge: live.contestBadge ?? currentLC.contestBadge,
          lastSynced: getPlatformSyncTime(live),
          loading: false,
          error: null,
        };

        const currentLogs = prev.recentLogs || [];
        const incomingLogs = (live.recentSubmissions || []).filter((inc) => {
          return !currentLogs.some((exist) => exist.notes === inc.notes && exist.date === inc.date);
        });

        const updatedMonthly = prev.monthlyActivity;
        const updatedAnnual = prev.annualActivity;
        const totalSolved =
          (Number(liveSolved) || 0) +
          (Number(prev.codeforces?.solved) || 0) +
          (Number(prev.codechef?.solved) || 0) +
          (Number(prev.geeksforgeeks?.solved || prev.gfg?.solved) || 0);

        return {
          ...prev,
          totalProblemsSolved: totalSolved,
          monthlyActivity: updatedMonthly,
          annualActivity: updatedAnnual,
          leetcode: updatedLC,
          recentLogs: [...incomingLogs, ...currentLogs].slice(0, 15),
        };
      });
      return { success: true, data: result.data };
    } else {
      setGrowthStats((prev) => ({
        ...prev,
        leetcode: {
          ...(prev.leetcode?.handle?.toLowerCase() === handle.toLowerCase() ? prev.leetcode : {}),
          loading: false,
          error: result.error || "Failed to sync LeetCode statistics.",
        },
      }));
      return { success: false, error: result.error };
    }
  };

  const syncGitHubData = async (handleToUse, options = { force: true }) => {
    const handle = handleToUse || profile.platformHandles?.github;
    if (!handle) {
      return { success: false, error: "No GitHub handle configured." };
    }

    setGrowthStats((prev) => ({
      ...prev,
      github: {
        ...(prev.github?.handle?.toLowerCase() === handle.toLowerCase() ? prev.github : {}),
        loading: true,
        error: null,
      },
    }));

    const result = await fetchLiveGitHubStats(handle, options);

    if (result.success && result.data) {
      const live = result.data;
      setGrowthStats((prev) => {
        const currentGH = prev.github?.handle?.toLowerCase() === handle.toLowerCase() ? prev.github : {};
        const updatedGH = {
          ...currentGH,
          handle: live.handle || handle,
          contributions: typeof live.contributions === "number" ? live.contributions : (currentGH.contributions ?? null),
          repos: typeof live.repos === "number" ? live.repos : (currentGH.repos ?? null),
          streak: typeof live.streak === "number" ? live.streak : (currentGH.streak ?? null),
          longestStreak: typeof live.longestStreak === "number" ? live.longestStreak : (currentGH.longestStreak ?? null),
          followers: live.followers ?? currentGH.followers ?? null,
          name: live.name || currentGH.name,
          avatar: live.avatar || currentGH.avatar,
          bio: live.bio || currentGH.bio,
          lastSynced: getPlatformSyncTime(live),
          loading: false,
          error: null,
        };

        const currentLogs = prev.recentLogs || [];
        const incomingLogs = (live.recentEvents || []).filter((inc) => {
          return !currentLogs.some((exist) => exist.notes === inc.notes && exist.date === inc.date);
        });

        const updatedMonthly = prev.monthlyActivity;
        const updatedAnnual = prev.annualActivity;

        return {
          ...prev,
          monthlyActivity: updatedMonthly,
          annualActivity: updatedAnnual,
          github: updatedGH,
          recentLogs: [...incomingLogs, ...currentLogs].slice(0, 15),
        };
      });
      return { success: true, data: result.data };
    } else {
      setGrowthStats((prev) => ({
        ...prev,
        github: {
          ...(prev.github?.handle?.toLowerCase() === handle.toLowerCase() ? prev.github : {}),
          loading: false,
          error: result.error || "Failed to sync GitHub statistics.",
        },
      }));
      return { success: false, error: result.error };
    }
  };

  const syncCodeforcesData = async (handleToUse, options = { force: true }) => {
    const handle = handleToUse || profile.platformHandles?.codeforces;
    if (!handle) {
      return { success: false, error: "No Codeforces handle configured." };
    }

    setGrowthStats((prev) => ({
      ...prev,
      codeforces: {
        ...(prev.codeforces?.handle?.toLowerCase() === handle.toLowerCase() ? prev.codeforces : {}),
        loading: true,
        error: null,
      },
    }));

    const result = await fetchLiveCodeforcesStats(handle, options);

    if (result.success && result.data) {
      const live = result.data;
      setGrowthStats((prev) => {
        const currentCF = prev.codeforces?.handle?.toLowerCase() === handle.toLowerCase() ? prev.codeforces : {};
        const liveSolved = typeof live.solved === "number" ? live.solved : (currentCF.solved ?? 0);

        const updatedCF = {
          ...currentCF,
          handle: live.handle || handle,
          rating: typeof live.rating === "number" ? live.rating : (currentCF.rating ?? 0),
          maxRating: typeof live.maxRating === "number" ? live.maxRating : (currentCF.maxRating ?? 0),
          rank: live.rank || currentCF.rank,
          maxRank: live.maxRank || currentCF.maxRank,
          solved: liveSolved,
          avatar: live.avatar || currentCF.avatar,
          lastSynced: getPlatformSyncTime(live),
          loading: false,
          error: null,
        };

        const currentLogs = prev.recentLogs || [];
        const incomingLogs = (live.recentSubmissions || []).filter((inc) => {
          return !currentLogs.some((exist) => exist.notes === inc.notes && exist.date === inc.date);
        });

        const updatedMonthly = prev.monthlyActivity;
        const updatedAnnual = prev.annualActivity;
        const totalSolved =
          (Number(prev.leetcode?.solved) || 0) +
          (Number(liveSolved) || 0) +
          (Number(prev.codechef?.solved) || 0) +
          (Number(prev.geeksforgeeks?.solved || prev.gfg?.solved) || 0);

        return {
          ...prev,
          totalProblemsSolved: totalSolved,
          monthlyActivity: updatedMonthly,
          annualActivity: updatedAnnual,
          codeforces: updatedCF,
          recentLogs: [...incomingLogs, ...currentLogs].slice(0, 15),
        };
      });
      return { success: true, data: result.data };
    } else {
      setGrowthStats((prev) => ({
        ...prev,
        codeforces: {
          ...(prev.codeforces?.handle?.toLowerCase() === handle.toLowerCase() ? prev.codeforces : {}),
          loading: false,
          error: result.error || "Failed to sync Codeforces statistics.",
        },
      }));
      return { success: false, error: result.error };
    }
  };

  const syncPlatformActivity = async (handles, options = {}) => {
    const result = await fetchCombinedActivity(handles, options);
    setGrowthStats((prev) => ({
      ...prev,
      platformActivity: result.success ? result.data.calendar : prev.platformActivity,
      platformActivitySources: result.success ? result.data.sources || {} : prev.platformActivitySources,
      platformActivityError: result.success ? null : result.error,
    }));
    return result;
  };

  const syncAllPlatforms = async (handlesToUse = null) => {
    const handles = handlesToUse || profile.platformHandles || {};
    // Runs alongside the per-platform syncs; the server fetches each platform's full calendar.
    const activityRequest = syncPlatformActivity(handles);
    const results = [];
    if (handles.leetcode) {
      results.push(await syncLeetCodeData(handles.leetcode, { force: false }));
      await new Promise((r) => setTimeout(r, 250));
    }
    if (handles.codeforces) {
      results.push(await syncCodeforcesData(handles.codeforces, { force: false }));
      await new Promise((r) => setTimeout(r, 250));
    }
    if (handles.codechef) {
      results.push(await syncCodeChefData(handles.codechef, { force: false }));
      await new Promise((r) => setTimeout(r, 250));
    }
    if (handles.gfg || handles.geeksforgeeks) {
      results.push(await syncGfgData(handles.gfg || handles.geeksforgeeks, { force: false }));
      await new Promise((r) => setTimeout(r, 250));
    }
    if (handles.github) {
      results.push(await syncGitHubData(handles.github, { force: false }));
    }
    await activityRequest;
    return results;
  };
  useEffect(() => {
    syncAllPlatformsRef.current = syncAllPlatforms;
  });

  const toggleCalendarReminder = (id) => runAction(async () => {
    requireUser();
    applyCalendar(await toggleReminderRemote(id));
  });

  const addCalendarEvent = (newEvent) => runAction(async () => {
    requireUser();
    const data = await addCalendarEventRemote(newEvent);
    applyCalendar(data.calendar);
    return data.event;
  }, { rethrow: true });

  const reminderSet = new Set(reminderIds);
  const calendarEvents = [
    ...customEvents.map((event) => ({ ...event, status: "Upcoming", tags: event.type ? [event.type] : [], isCustom: true })),
    ...contests,
  ].map((event) => ({ ...event, isReminderSet: reminderSet.has(event.id) }));

  return (
    <AppContext.Provider
      value={{
        activePage,
        setActivePage,
        user,
        isSessionLoading,
        connection,
        retryConnection,
        actionError,
        clearActionError: () => setActionError(""),
        openAuthPage,
        closeAuthPage,
        login,
        register,
        logout,
        profile,
        updateProfile,
        isConnectingPlatforms,
        finishConnectingPlatforms,
        growthStats,
        setDailyGoal,
        syncCodeChefData,
        syncGfgData,
        syncLeetCodeData,
        syncGitHubData,
        syncCodeforcesData,
        syncAllPlatforms,
        dailyChallenges,
        refreshDailyChallenge,
        calendarEvents,
        contestsError,
        isContestsLoading,
        refreshLiveContests,
        toggleCalendarReminder,
        addCalendarEvent,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useAppContext must be used within an AppProvider");
  }
  return context;
}
