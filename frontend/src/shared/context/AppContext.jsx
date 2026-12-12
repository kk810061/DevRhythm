/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  checkSession,
  fetchHealth,
  loginUser,
  logoutUser,
  registerUser,
  updateProfileRemote,
} from "../services/authService.js";
import { clearLegacyBrowserData, getStoredToken, onConnectionIssue } from "../services/apiClient.js";
import {
  addCalendarEventRemote,
  fetchGrowthLogs,
  submitGrowthLog,
  toggleReminderRemote,
  updateDailyGoal,
} from "../services/growthService.js";
import { fetchLiveCodeChefStats } from "../services/codechefService.js";
import { fetchLiveGfgStats } from "../services/gfgService.js";
import { fetchLiveLeetCodeStats, fetchDailyChallenge } from "../services/leetcodeService.js";
import { fetchLiveGitHubStats } from "../services/githubService.js";
import { fetchLiveCodeforcesStats } from "../services/codeforcesService.js";
import { fetchLiveContests } from "../services/contestClientService.js";
import {
  fetchApplications,
  createRemoteApplication,
  updateRemoteApplication,
  deleteRemoteApplication,
} from "../services/applicationService.js";

const AppContext = createContext(undefined);

const SIGN_IN_REQUIRED = "Sign in to save your data.";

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
  const validPages = ["overview", "career", "applications", "calendar", "profile", "auth"];
  return validPages.includes(path) ? path : "404";
}

const EMPTY_PROFILE = {
  name: "",
  email: "",
  university: "",
  degree: "",
  gradYear: "",
  targetRoles: [],
  skills: [],
  resumeSummary: "",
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
};

function profileFromUser(user) {
  if (!user) return EMPTY_PROFILE;
  return {
    name: user.name || "",
    email: user.email || "",
    university: user.university || "",
    degree: user.degree || "",
    gradYear: user.gradYear || "",
    targetRoles: user.targetRoles || [],
    skills: user.skills || [],
    resumeSummary: user.resumeSummary || "",
    platformHandles: { ...EMPTY_PROFILE.platformHandles, ...(user.platformHandles || {}) },
    profileImage: user.profileImage || "",
  };
}

function normalizeApplication(app) {
  return { ...app, id: String(app._id || app.id) };
}

export function AppProvider({ children }) {
  const [activePage, setActivePageState] = useState(() => getPageFromUrl());

  const setActivePage = (page) => {
    setActivePageState(page);
    try {
      if (typeof window !== "undefined") {
        const targetUrl = page === "overview" ? "/" : `/${page}`;
        if (window.location.pathname !== targetUrl) {
          window.history.pushState({ page }, "", targetUrl);
        }
      }
    } catch (e) {
      console.warn("Failed to update history state:", e);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      setActivePageState(getPageFromUrl());
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const [user, setUser] = useState(null);
  const [isSessionLoading, setIsSessionLoading] = useState(() => Boolean(getStoredToken()));
  const [connection, setConnection] = useState({ api: "checking", database: null });
  const [actionError, setActionError] = useState("");
  const syncAllPlatformsRef = useRef(null);
  const [authReturnPage, setAuthReturnPage] = useState("overview");
  const openAuthPage = () => {
    setAuthReturnPage(activePage === "auth" ? "overview" : activePage);
    setActivePage("auth");
  };
  const closeAuthPage = () => setActivePage(authReturnPage);

  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [applications, setApplications] = useState([]);
  const [applicationsError, setApplicationsError] = useState("");
  const [isApplicationsLoading, setIsApplicationsLoading] = useState(false);
  const [growthStats, setGrowthStats] = useState(EMPTY_GROWTH_STATS);
  const [contests, setContests] = useState([]);
  const [contestsError, setContestsError] = useState("");
  const [isContestsLoading, setIsContestsLoading] = useState(true);
  const [customEvents, setCustomEvents] = useState([]);
  const [reminderIds, setReminderIds] = useState([]);
  const [dailyChallenge, setDailyChallenge] = useState(null);
  const [dailyChallengeError, setDailyChallengeError] = useState("");
  const [isDailyChallengeLoading, setIsDailyChallengeLoading] = useState(true);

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

  const refreshDailyChallenge = async () => {
    setIsDailyChallengeLoading(true);
    try {
      const res = await fetchDailyChallenge();
      if (res?.success && res.data) {
        setDailyChallenge(res.data);
        setDailyChallengeError("");
        return res.data;
      }
      setDailyChallenge(null);
      setDailyChallengeError(res?.error || "Today's challenge is unavailable right now.");
    } catch (err) {
      setDailyChallenge(null);
      setDailyChallengeError(err.message);
    } finally {
      setIsDailyChallengeLoading(false);
    }
    return null;
  };

  const refreshApplications = async () => {
    if (!getStoredToken()) {
      setApplications([]);
      setApplicationsError("");
      return;
    }
    setIsApplicationsLoading(true);
    try {
      const list = await fetchApplications();
      setApplications(list.map(normalizeApplication));
      setApplicationsError("");
    } catch (err) {
      setApplicationsError(err.message);
    } finally {
      setIsApplicationsLoading(false);
    }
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
        recentLogs: [...events, ...(prev.recentLogs || [])].slice(0, 20),
      }));
    } catch (err) {
      setActionError(`Could not load your logged activity: ${err.message}`);
    }
  };

  // Puts a signed-in user's server data into state, then fetches everything that depends on it.
  const startUserSession = (sessionUser) => {
    setUser(sessionUser);
    setProfile(profileFromUser(sessionUser));
    setGrowthStats({ ...EMPTY_GROWTH_STATS, ...(sessionUser.growth || {}) });
    applyCalendar(sessionUser.calendar);
    refreshApplications();
    loadGrowthLogs();
    const handles = sessionUser.platformHandles;
    if (handles && Object.values(handles).some(Boolean)) {
      setTimeout(() => syncAllPlatformsRef.current?.(handles)?.catch(() => {}), 0);
    }
  };

  const resetUserState = () => {
    setUser(null);
    setProfile(EMPTY_PROFILE);
    setApplications([]);
    setApplicationsError("");
    setGrowthStats(EMPTY_GROWTH_STATS);
    setCustomEvents([]);
    setReminderIds([]);
  };

  const restoreSession = async () => {
    if (!getStoredToken()) {
      setIsSessionLoading(false);
      return;
    }
    setIsSessionLoading(true);
    const result = await checkSession();
    if (result.user) {
      startUserSession(result.user);
    } else if (result.error) {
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
    if (dailyChallengeError || !dailyChallenge) refreshDailyChallenge();
    if (next.database && !user && getStoredToken()) restoreSession();
    else if (next.database && user && applicationsError) refreshApplications();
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
    if (data.user) startUserSession(data.user);
    return data;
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
    const savedUser = await updateProfileRemote(next);
    setUser(savedUser);
    setProfile(profileFromUser(savedUser));
    const handles = updated.platformHandles || savedUser?.platformHandles;
    if (handles && Object.values(handles).some(Boolean)) {
      syncAllPlatformsRef.current?.(handles)?.catch(() => {});
    }
    return savedUser;
  }, { rethrow: true });

  const createManualApplication = (appData) => runAction(async () => {
    requireUser();
    const saved = await createRemoteApplication(appData);
    setApplications((prev) => [normalizeApplication(saved), ...prev]);
    return saved;
  }, { rethrow: true });

  const updateApplicationFields = (id, fields) => runAction(async () => {
    requireUser();
    if (!id || String(id) === "undefined") return null;
    const saved = await updateRemoteApplication(id, fields);
    setApplications((prev) =>
      prev.map((app) => (app.id === String(id) ? normalizeApplication(saved) : app)),
    );
    return saved;
  });

  const updateApplicationStatus = (id, status) => updateApplicationFields(id, { status });
  const updateApplicationNotes = (id, notes) => updateApplicationFields(id, { notes });

  const deleteApplication = (id) => runAction(async () => {
    requireUser();
    await deleteRemoteApplication(id);
    setApplications((prev) => prev.filter((app) => app.id !== String(id)));
  });

  const setDailyGoal = (goal) => runAction(async () => {
    requireUser();
    const target = Math.max(1, parseInt(goal, 10) || 1);
    applyGrowth(await updateDailyGoal(target));
  });

  const completeDailyChallenge = () => runAction(async () => {
    requireUser();
    if (!dailyChallenge || growthStats.dailyChallengeCompleted) return;
    const notes = `Solved Daily Challenge: ${dailyChallenge.title}`;
    const data = await submitGrowthLog({
      platform: dailyChallenge.platform || "LeetCode",
      problemsSolved: 1,
      notes,
      dailyChallenge: true,
    });
    applyGrowth(data.growth);
    const event = {
      date: String(data.log?.date || new Date().toISOString()).slice(0, 10),
      platform: dailyChallenge.platform || "LeetCode",
      problemsSolved: 1,
      difficulty: dailyChallenge.difficulty || "",
      category: dailyChallenge.category || "Daily challenge",
      notes,
    };
    setGrowthStats((prev) => ({
      ...prev,
      monthlyActivity: mergeLiveEventsIntoMonthlyActivity(prev.monthlyActivity, [event]),
      annualActivity: mergeLiveEventsIntoAnnualActivity(prev.annualActivity, [event]),
      recentLogs: [event, ...(prev.recentLogs || [])].slice(0, 20),
    }));
  });

  // Helper to merge live platform submissions and activity events into rolling monthlyActivity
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

        const updatedMonthly = mergeLiveEventsIntoMonthlyActivity(prev.monthlyActivity, incomingLogs);
        const updatedAnnual = mergeLiveEventsIntoAnnualActivity(prev.annualActivity || [], incomingLogs);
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

        const updatedMonthly = mergeLiveEventsIntoMonthlyActivity(prev.monthlyActivity, incomingLogs);
        const updatedAnnual = mergeLiveEventsIntoAnnualActivity(prev.annualActivity || [], incomingLogs);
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

        const updatedMonthly = mergeLiveEventsIntoMonthlyActivity(prev.monthlyActivity, live.recentSubmissions || []);
        const updatedAnnual = mergeLiveEventsIntoAnnualActivity(prev.annualActivity || [], live.recentSubmissions || []);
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

        const updatedMonthly = mergeLiveEventsIntoMonthlyActivity(prev.monthlyActivity, incomingLogs);
        const updatedAnnual = mergeLiveEventsIntoAnnualActivity(prev.annualActivity || [], incomingLogs);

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

        const updatedMonthly = mergeLiveEventsIntoMonthlyActivity(prev.monthlyActivity, live.recentSubmissions || []);
        const updatedAnnual = mergeLiveEventsIntoAnnualActivity(prev.annualActivity || [], live.recentSubmissions || []);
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

  const syncAllPlatforms = async (handlesToUse = null) => {
    const handles = handlesToUse || profile.platformHandles || {};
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

  const dailyChallengeView = dailyChallenge
    ? { ...dailyChallenge, completed: Boolean(growthStats.dailyChallengeCompleted) }
    : null;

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
        applications,
        applicationsError,
        isApplicationsLoading,
        refreshApplications,
        createManualApplication,
        updateApplicationStatus,
        updateApplicationNotes,
        deleteApplication,
        growthStats,
        setDailyGoal,
        syncCodeChefData,
        syncGfgData,
        syncLeetCodeData,
        syncGitHubData,
        syncCodeforcesData,
        syncAllPlatforms,
        dailyChallenge: dailyChallengeView,
        dailyChallengeError,
        isDailyChallengeLoading,
        refreshDailyChallenge,
        completeDailyChallenge,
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
