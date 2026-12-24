// Detailed, per-platform statistics for the Platforms page.
// Every result carries `calendar`: [{ date: "YYYY-MM-DD", count }] for the heatmap,
// plus stats that only make sense for that platform.

import { isValidHandle as isValidLeetCode } from "./leetcodeService.js";
import { isValidHandle as isValidCodeChef } from "./codechefService.js";
import { isValidHandle as isValidGfg, getGfgProfile } from "./gfgService.js";
import { isValidHandle as isValidGitHub } from "./githubService.js";
import { gitHubRateLimitMessage, githubApiHeaders, isGitHubRateLimited } from "./githubApi.js";
import { practiceDays } from "../utils/practiceDays.js";

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const timeout = (ms) => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function addToCalendar(map, date, amount = 1) {
  map.set(date, (map.get(date) || 0) + amount);
}

function calendarFromMap(map) {
  return [...map.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Streaks over the last year of a calendar, counting only days with activity.
export function computeStreaks(calendar, today = new Date()) {
  const active = new Set(calendar.filter((d) => d.count > 0).map((d) => d.date));
  let longest = 0;
  let run = 0;
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 365);
  for (let d = new Date(start); d <= today; d.setUTCDate(d.getUTCDate() + 1)) {
    if (active.has(toIsoDate(d))) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  // Current streak may still be alive if today has no activity yet.
  let current = 0;
  const cursor = new Date(today);
  if (!active.has(toIsoDate(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (active.has(toIsoDate(cursor))) {
    current += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { current, longest, activeDays: active.size };
}

function withCache(key, forceRefresh, loader, { ttl = CACHE_TTL_MS } = {}) {
  const now = Date.now();
  const hit = cache.get(key);
  if (!forceRefresh && hit && now - hit.timestamp < ttl) {
    return Promise.resolve({ ...hit.data, cached: true });
  }
  return loader().then((data) => {
    // A partial result (rating history missing) isn't cached, so the next load tries again.
    if (data?.success && !data.ratingHistoryMissing) cache.set(key, { timestamp: now, data });
    // Rate limited: the last good result, however old, beats an error.
    if (data?.rateLimited && hit) return { ...hit.data, cached: true, stale: true, warning: data.error };
    return data;
  });
}

function networkError(platform, err) {
  if (err?.name === "TimeoutError" || err?.name === "AbortError") {
    return { success: false, error: `Connection to ${platform} timed out. Please try again shortly.` };
  }
  return { success: false, error: `Network error connecting to ${platform}: ${err?.message || err}` };
}

/* ------------------------------- LeetCode -------------------------------- */

const LEETCODE_DETAILS_QUERY = `
  query details($username: String!) {
    matchedUser(username: $username) {
      username
      profile { ranking reputation realName userAvatar }
      submitStatsGlobal {
        acSubmissionNum { difficulty count submissions }
        totalSubmissionNum { difficulty count submissions }
      }
      userCalendar { activeYears streak totalActiveDays submissionCalendar }
      problemsSolvedBeatsStats { difficulty percentage }
      languageProblemCount { languageName problemsSolved }
      tagProblemCounts {
        advanced { tagName problemsSolved }
        intermediate { tagName problemsSolved }
        fundamental { tagName problemsSolved }
      }
      badges { id displayName }
    }
    allQuestionsCount { difficulty count }
    recentAcSubmissionList(username: $username, limit: 50) { title titleSlug timestamp }
    recentSubmissionList(username: $username, limit: 50) { title titleSlug timestamp statusDisplay lang }
    userProfileUserQuestionProgressV2(userSlug: $username) {
      numFailedQuestions { count difficulty }
      totalQuestionBeatsPercentage
    }
    userContestRanking(username: $username) {
      attendedContestsCount rating globalRanking totalParticipants topPercentage badge { name }
    }
    userContestRankingHistory(username: $username) {
      attended rating ranking problemsSolved totalProblems contest { title startTime }
    }
  }
`;

const LEETCODE_SLUG = /^[a-z0-9-]{1,120}$/;

/**
 * LeetCode contest rating and record. LeetCode lists every contest in the history, so only
 * attended ones are kept. Returns `contest: null` until the user has a rating.
 */
function mostCommon(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

export function summarizeLeetCodeContests(ranking, historyRaw) {
  const history = (historyRaw || [])
    .filter((h) => h?.attended && h.contest?.startTime && Number.isFinite(h.rating))
    .sort((a, b) => a.contest.startTime - b.contest.startTime)
    .map((h) => ({
      date: toIsoDate(new Date(h.contest.startTime * 1000)),
      name: h.contest.title,
      rating: Math.round(h.rating),
      // A rank of 0 means LeetCode has no rank for that contest.
      rank: h.ranking > 0 ? h.ranking : null,
      solved: h.problemsSolved ?? null,
      total: h.totalProblems ?? null,
    }));

  if (!ranking || !Number.isFinite(ranking.rating) || !(ranking.attendedContestsCount > 0)) {
    return { contest: null, ratingHistory: history };
  }

  const changes = history.slice(1).map((h, i) => h.rating - history[i].rating);
  const ranks = history.map((h) => h.rank).filter(Boolean);
  const peak = history.reduce((best, h) => (!best || h.rating > best.rating ? h : best), null);
  const withScore = history.filter((h) => h.solved !== null && h.total);
  const latest = history[history.length - 1];

  return {
    contest: {
      rating: Math.round(ranking.rating),
      globalRank: ranking.globalRanking || null,
      totalParticipants: ranking.totalParticipants || null,
      topPercentage: ranking.topPercentage ?? null,
      attended: ranking.attendedContestsCount,
      badge: ranking.badge?.name || null,
      peakRating: peak ? Math.max(peak.rating, Math.round(ranking.rating)) : Math.round(ranking.rating),
      peakContest: peak && peak.rating >= Math.round(ranking.rating) ? peak.name : null,
      bestRank: ranks.length ? Math.min(...ranks) : null,
      latestRank: latest?.rank ?? null,
      latestContest: latest?.name || null,
      lastChange: changes.length ? changes[changes.length - 1] : null,
      maxGain: changes.some((c) => c > 0) ? Math.max(...changes) : null,
      maxDrop: changes.some((c) => c < 0) ? Math.min(...changes) : null,
      avgSolved: withScore.length
        ? Math.round((withScore.reduce((sum, h) => sum + h.solved, 0) / withScore.length) * 10) / 10
        : null,
      // The usual number of problems; a few early contests had more.
      problemsPerContest: withScore.length ? mostCommon(withScore.map((h) => h.total)) : null,
      fullSolves: withScore.filter((h) => h.solved === h.total).length,
    },
    ratingHistory: history,
  };
}

/**
 * Second LeetCode request: the heatmap for each year the user was active, and difficulty and
 * topics for the recently submitted problems. Only what the first request made worth asking.
 */
async function fetchLeetCodeExtras(username, years, slugs) {
  const yearFields = years.map((y) => `y${y}: userCalendar(year: ${y}) { submissionCalendar }`).join("\n");
  const questionFields = slugs
    .map((slug, i) => `q${i}: question(titleSlug: "${slug}") { titleSlug difficulty topicTags { name } }`)
    .join("\n");
  const text = `query extras($username: String!) {
    ${yearFields ? `matchedUser(username: $username) { ${yearFields} }` : ""}
    ${questionFields}
  }`;
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://leetcode.com", "User-Agent": BROWSER_UA },
    body: JSON.stringify({ query: text, variables: { username } }),
    signal: timeout(12000),
  });
  if (!res.ok) return {};
  const data = (await res.json())?.data || {};

  const calendarsByYear = {};
  for (const y of years) {
    try {
      const raw = JSON.parse(data.matchedUser?.[`y${y}`]?.submissionCalendar || "{}");
      const map = new Map();
      for (const [ts, count] of Object.entries(raw)) addToCalendar(map, toIsoDate(new Date(Number(ts) * 1000)), Number(count) || 0);
      calendarsByYear[y] = calendarFromMap(map);
    } catch {
      // A year that fails to parse is left out of the picker.
    }
  }
  const questions = {};
  slugs.forEach((slug, i) => {
    const q = data[`q${i}`];
    if (q?.titleSlug === slug) questions[slug] = { difficulty: q.difficulty, topics: (q.topicTags || []).map((t) => t.name) };
  });
  return { calendarsByYear, questions };
}

/**
 * Recent problems with every attempt LeetCode still lists. The accepted list reaches further
 * back than the all-submissions list (both stop at 20), so it decides what counts as solved.
 */
function buildRecentProblems(recentAll, recentAc) {
  const problems = new Map();
  const touch = (s) => {
    if (!problems.has(s.titleSlug)) {
      problems.set(s.titleSlug, { slug: s.titleSlug, title: s.title || s.titleSlug, attempts: [], solvedAt: null, lastAt: 0 });
    }
    return problems.get(s.titleSlug);
  };
  for (const s of recentAll) {
    const at = Number(s.timestamp) * 1000;
    const p = touch(s);
    p.attempts.push({ status: s.statusDisplay, at, lang: s.lang });
    p.lastAt = Math.max(p.lastAt, at);
  }
  for (const s of recentAc) {
    const at = Number(s.timestamp) * 1000;
    const p = touch(s);
    p.solvedAt = Math.max(p.solvedAt || 0, at);
    p.lastAt = Math.max(p.lastAt, at);
  }
  return [...problems.values()]
    .map((p) => ({
      ...p,
      solved: p.solvedAt !== null || p.attempts.some((a) => a.status === "Accepted"),
      attempts: p.attempts.sort((a, b) => a.at - b.at),
    }))
    .sort((a, b) => b.lastAt - a.lastAt);
}

export async function getLeetCodeDetails(handle, { forceRefresh = false } = {}) {
  if (!isValidLeetCode(handle)) return { success: false, error: "Invalid LeetCode handle." };
  const username = handle.trim();

  return withCache(`leetcode:${username.toLowerCase()}`, forceRefresh, async () => {
    try {
      const query = (text) =>
        fetch("https://leetcode.com/graphql", {
          method: "POST",
          headers: { "Content-Type": "application/json", Referer: "https://leetcode.com", "User-Agent": BROWSER_UA },
          body: JSON.stringify({ query: text, variables: { username } }),
          signal: timeout(12000),
        });
      let res = await query(LEETCODE_DETAILS_QUERY);
      if (!res.ok) return { success: false, error: `LeetCode API responded with status ${res.status}.` };
      let json = await res.json();
      // A private heatmap makes LeetCode refuse `userCalendar`, which nulls the whole
      // matchedUser. Ask again without the calendar so the rest of the profile still loads.
      const calendarRefused = (json.errors || []).some((e) => e.path?.includes("userCalendar"));
      if (!json.data?.matchedUser && calendarRefused) {
        res = await query(LEETCODE_DETAILS_QUERY.replace(/^\s*userCalendar \{[^}]*\}\s*$/m, ""));
        if (!res.ok) return { success: false, error: `LeetCode API responded with status ${res.status}.` };
        json = await res.json();
      }
      const user = json.data?.matchedUser;
      if (!user) return { success: false, error: `LeetCode user '${username}' not found.` };

      const byDifficulty = (list) =>
        Object.fromEntries((list || []).map((x) => [x.difficulty.toLowerCase(), x]));
      const ac = byDifficulty(user.submitStatsGlobal?.acSubmissionNum);
      const total = byDifficulty(user.submitStatsGlobal?.totalSubmissionNum);
      const available = Object.fromEntries((json.data?.allQuestionsCount || []).map((x) => [x.difficulty.toLowerCase(), x.count]));

      const calendarMap = new Map();
      try {
        const raw = JSON.parse(user.userCalendar?.submissionCalendar || "{}");
        for (const [ts, count] of Object.entries(raw)) {
          addToCalendar(calendarMap, toIsoDate(new Date(Number(ts) * 1000)), Number(count) || 0);
        }
      } catch {
        // Calendar is optional.
      }
      // A private heatmap comes back empty even when the user has solved problems.
      // Fall back to the recent accepted list, one entry per distinct problem.
      let calendarSource = "submissions";
      if (!calendarMap.size && (ac.all?.count || 0) > 0) {
        calendarSource = "hidden";
        const seen = new Set();
        for (const s of json.data?.recentAcSubmissionList || []) {
          if (!s?.timestamp || seen.has(s.titleSlug)) continue;
          seen.add(s.titleSlug);
          addToCalendar(calendarMap, toIsoDate(new Date(Number(s.timestamp) * 1000)));
        }
        if (calendarMap.size) calendarSource = "recent";
      }
      const calendar = calendarFromMap(calendarMap);

      // Different problems solved per day. The calendar counts every submission, retries
      // included, and LeetCode publishes only the latest 20 accepted ones, so what was solved
      // on earlier days isn't known.
      let solvedCalendar = calendar;
      let solvedExactFrom = null;
      if (calendarSource === "submissions") {
        const recentAc = (json.data?.recentAcSubmissionList || []).filter((s) => s?.timestamp);
        const solvedByDay = new Map();
        for (const s of recentAc) {
          const date = toIsoDate(new Date(Number(s.timestamp) * 1000));
          if (!solvedByDay.has(date)) solvedByDay.set(date, new Set());
          solvedByDay.get(date).add(s.titleSlug);
        }
        // With a full list (20 entries) the oldest day may have more accepted problems than
        // listed, so only days after it are exact. A shorter list is the whole history.
        const oldest = recentAc.reduce((min, s) => Math.min(min, Number(s.timestamp)), Infinity);
        const oldestDay = Number.isFinite(oldest) ? toIsoDate(new Date(oldest * 1000)) : null;
        const complete = recentAc.length < 20;
        solvedCalendar = calendarFromMap(new Map([...solvedByDay].map(([date, slugs]) => [date, slugs.size])));
        // The oldest day is exact too when the list accounts for every submission made on it.
        if (oldestDay) {
          const onOldestDay = recentAc.filter((s) => toIsoDate(new Date(Number(s.timestamp) * 1000)) === oldestDay).length;
          const coversOldestDay = complete || onOldestDay === calendarMap.get(oldestDay);
          solvedExactFrom = coversOldestDay ? oldestDay : toIsoDate(new Date(Date.parse(`${oldestDay}T00:00:00Z`) + 86400000));
        }
      }

      const acceptedSubs = ac.all?.submissions || 0;
      const totalSubs = total.all?.submissions || 0;

      const tags = ["advanced", "intermediate", "fundamental"].flatMap((level) =>
        (user.tagProblemCounts?.[level] || []).map((t) => ({ name: t.tagName, solved: t.problemsSolved, level }))
      );

      const { contest, ratingHistory: history } = summarizeLeetCodeContests(
        json.data?.userContestRanking,
        json.data?.userContestRankingHistory,
      );

      const recentAll = (json.data?.recentSubmissionList || []).filter((x) => x?.timestamp && LEETCODE_SLUG.test(x.titleSlug || ""));
      const recentAcList = (json.data?.recentAcSubmissionList || []).filter((x) => x?.timestamp && LEETCODE_SLUG.test(x.titleSlug || ""));
      let recentProblems = buildRecentProblems(recentAll, recentAcList).slice(0, 20);
      const activeYears = (user.userCalendar?.activeYears || []).filter((y) => Number.isInteger(y)).sort((a, b) => b - a);
      let calendarsByYear = {};
      if (activeYears.length || recentProblems.length) {
        try {
          const extras = await fetchLeetCodeExtras(username, activeYears, recentProblems.map((p) => p.slug));
          calendarsByYear = extras.calendarsByYear || {};
          recentProblems = recentProblems.map((p) => ({ ...p, ...(extras.questions?.[p.slug] || {}) }));
        } catch {
          // Year heatmaps and problem details are extras; the profile stands without them.
        }
      }

      const beats = Object.fromEntries(
        (user.problemsSolvedBeatsStats || []).filter((b) => b?.percentage != null).map((b) => [b.difficulty.toLowerCase(), b.percentage])
      );
      const progress = json.data?.userProfileUserQuestionProgressV2;
      const failed = Object.fromEntries((progress?.numFailedQuestions || []).map((f) => [f.difficulty.toLowerCase(), f.count]));
      const rate = (k) => (total[k]?.submissions ? Math.round(((ac[k]?.submissions || 0) / total[k].submissions) * 1000) / 10 : null);

      return {
        success: true,
        platform: "leetcode",
        handle: user.username,
        name: user.profile?.realName || user.username,
        avatar: user.profile?.userAvatar || null,
        ranking: user.profile?.ranking || null,
        reputation: user.profile?.reputation || 0,
        solved: {
          all: ac.all?.count || 0,
          easy: ac.easy?.count || 0,
          medium: ac.medium?.count || 0,
          hard: ac.hard?.count || 0,
        },
        available: {
          all: available.all || 0,
          easy: available.easy || 0,
          medium: available.medium || 0,
          hard: available.hard || 0,
        },
        totalSubmissions: totalSubs,
        acceptanceRate: totalSubs ? Math.round((acceptedSubs / totalSubs) * 1000) / 10 : null,
        streak: user.userCalendar?.streak || 0,
        activeDays: user.userCalendar?.totalActiveDays || 0,
        languages: (user.languageProblemCount || [])
          .map((l) => ({ name: l.languageName, count: l.problemsSolved }))
          .sort((a, b) => b.count - a.count),
        tags: tags.sort((a, b) => b.solved - a.solved).slice(0, 12),
        // Every topic, with the level LeetCode files it under.
        topics: tags,
        // Share of LeetCode users with fewer problems solved, overall and per difficulty.
        beats: {
          all: progress?.totalQuestionBeatsPercentage ?? null,
          easy: beats.easy ?? null,
          medium: beats.medium ?? null,
          hard: beats.hard ?? null,
        },
        // Problems with submissions but no accepted answer.
        unsolved: {
          all: (failed.easy || 0) + (failed.medium || 0) + (failed.hard || 0),
          easy: failed.easy || 0,
          medium: failed.medium || 0,
          hard: failed.hard || 0,
        },
        acceptanceByDifficulty: { easy: rate("easy"), medium: rate("medium"), hard: rate("hard") },
        recentProblems,
        activeYears,
        calendarsByYear,
        badges: (user.badges || []).map((b) => b.displayName),
        contest,
        ratingHistory: history,
        calendar,
        solvedCalendar,
        // From this day on `solvedCalendar` is complete; before it, it is a minimum.
        solvedExactFrom,
        // "submissions" full yearly heatmap, "recent" heatmap is private so only recent
        // accepted problems are known, "hidden" heatmap is private and nothing is public.
        calendarSource,
        syncedAt: new Date().toISOString(),
      };
    } catch (err) {
      return networkError("LeetCode", err);
    }
  });
}

/* ------------------------------ Codeforces ------------------------------- */

const CF_HANDLE = /^[a-zA-Z0-9_.-]{2,40}$/;

async function cfApi(path) {
  const res = await fetch(`https://codeforces.com/api/${path}`, { signal: timeout(12000) });
  const json = await res.json().catch(() => null);
  if (!json || json.status !== "OK") {
    const error = new Error(json?.comment || `Codeforces API responded with status ${res.status}.`);
    error.isApi = true;
    throw error;
  }
  return json.result;
}

const CF_VERDICT_LABELS = {
  OK: "Accepted",
  WRONG_ANSWER: "Wrong answer",
  TIME_LIMIT_EXCEEDED: "Time limit",
  MEMORY_LIMIT_EXCEEDED: "Memory limit",
  RUNTIME_ERROR: "Runtime error",
  COMPILATION_ERROR: "Compilation error",
  IDLENESS_LIMIT_EXCEEDED: "Idleness limit",
};
const cfVerdictLabel = (v) =>
  CF_VERDICT_LABELS[v] || v.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

// Codeforces lists compiler versions ("GNU G++17 7.3.0", "PyPy 3-64"); group them by language.
const CF_LANGUAGE_FAMILIES = [
  [/c\+\+|g\+\+|clang\+\+|msvc/i, "C++"],
  [/pypy|python/i, "Python"],
  [/kotlin/i, "Kotlin"],
  [/java(?!script)/i, "Java"],
  [/c#|mono|\.net/i, "C#"],
  [/rust/i, "Rust"],
  [/\bgo\b/i, "Go"],
  [/javascript|node/i, "JavaScript"],
  [/haskell/i, "Haskell"],
  [/ruby/i, "Ruby"],
  [/scala/i, "Scala"],
  [/pascal|delphi/i, "Pascal"],
  [/\bphp\b/i, "PHP"],
  [/\bd\b|dmd|ldc/i, "D"],
  [/ocaml/i, "OCaml"],
  [/perl/i, "Perl"],
  [/\bgnu c\b|\bc11\b|gnu c11|^c\b/i, "C"],
];
export function cfLanguageFamily(name) {
  const lang = String(name || "").trim();
  if (!lang) return "Other";
  const hit = CF_LANGUAGE_FAMILIES.find(([re]) => re.test(lang));
  return hit ? hit[1] : lang.replace(/\s*\(.*\)$/, "");
}

// The kind of round, read from its name.
function cfDivision(contestName) {
  const n = contestName || "";
  if (/educational/i.test(n)) return "Educational";
  if (/global round/i.test(n)) return "Global";
  if (/div\.?\s*1\s*\+\s*div\.?\s*2/i.test(n)) return "Div. 1 + 2";
  const div = n.match(/div\.?\s*([1-4])/i);
  if (div) return `Div. ${div[1]}`;
  return "Other";
}
const CF_DIVISION_ORDER = ["Div. 1", "Div. 1 + 2", "Div. 2", "Div. 3", "Div. 4", "Educational", "Global", "Other"];

const cfProblemId = (p) => `${p.contestId ?? p.problemsetName}-${p.index}`;
function cfProblemUrl(p) {
  if (!p.contestId) return null;
  return p.contestId >= 100000
    ? `https://codeforces.com/gym/${p.contestId}/problem/${p.index}`
    : `https://codeforces.com/contest/${p.contestId}/problem/${p.index}`;
}

const RECENT_PROBLEMS = 20;

/** Every stat on the Codeforces page, from the three API responses. Pure, so it can be tested offline. */
export function summarizeCodeforces(info, ratingChanges = [], submissions = []) {
  // Oldest first, so "first" means the first time it happened.
  // Codeforces sends newest first, so for equal times a later position means an earlier submission.
  const chronological = submissions
    .map((s, i) => ({ s, i }))
    .sort((a, b) => a.s.creationTimeSeconds - b.s.creationTimeSeconds || (a.s.id && b.s.id ? a.s.id - b.s.id : b.i - a.i))
    .map(({ s }) => s);

  const calendarMap = new Map();
  const yearMaps = {};
  const verdicts = {};
  const tried = new Map(); // id -> problem
  const solved = new Map(); // id -> { problem, at, type, lang, attempts }
  const attemptsBefore = new Map(); // id -> submissions until the first accept
  const contestResult = new Map(); // id -> solved during the contest?
  const solvedInContest = new Map(); // contestId -> Set of indexes solved live

  for (const s of chronological) {
    const date = toIsoDate(new Date(s.creationTimeSeconds * 1000));
    addToCalendar(calendarMap, date);
    const year = date.slice(0, 4);
    addToCalendar((yearMaps[year] ||= new Map()), date);

    const verdict = s.verdict || "TESTING";
    verdicts[verdict] = (verdicts[verdict] || 0) + 1;
    if (!s.problem) continue;

    const id = cfProblemId(s.problem);
    const type = s.author?.participantType || "PRACTICE";
    if (!tried.has(id)) tried.set(id, s.problem);
    if (verdict === "TESTING") continue;

    if (!solved.has(id)) {
      attemptsBefore.set(id, (attemptsBefore.get(id) || 0) + 1);
      if (verdict === "OK") {
        solved.set(id, { problem: s.problem, at: s.creationTimeSeconds, type, lang: cfLanguageFamily(s.programmingLanguage) });
      }
    }
    if (type === "CONTESTANT") {
      contestResult.set(id, contestResult.get(id) || verdict === "OK");
      if (verdict === "OK" && s.contestId) {
        if (!solvedInContest.has(s.contestId)) solvedInContest.set(s.contestId, new Set());
        solvedInContest.get(s.contestId).add(s.problem.index);
      }
    }
  }

  // Each distinct problem counts once, on the day it was first accepted.
  const solvedMap = new Map();
  for (const x of solved.values()) addToCalendar(solvedMap, toIsoDate(new Date(x.at * 1000)));

  const solvedList = [...solved.values()];
  const count = (list, key) => {
    const out = {};
    for (const item of list) {
      const k = key(item);
      if (k != null) out[k] = (out[k] || 0) + 1;
    }
    return out;
  };

  const ratingBuckets = count(solvedList, (x) => (x.problem.rating ? String(x.problem.rating) : "Unrated"));
  const tags = count(solvedList.flatMap((x) => x.problem.tags || []), (t) => t);
  const languages = count(solvedList, (x) => x.lang);
  // How far into a round the user gets: A, B, C… (E1 and E2 both count as E). Rare deep letters share a column.
  const letters = count(solvedList, (x) => {
    const letter = String(x.problem.index || "").match(/^[A-Z]/i)?.[0]?.toUpperCase();
    if (!letter) return null;
    return letter > "H" ? "I+" : letter;
  });

  const how = count(solvedList, (x) => x.type);
  const missedInContest = [...contestResult.entries()].filter(([, ok]) => !ok).map(([id]) => id);

  const hardest = solvedList
    .filter((x) => x.problem.rating)
    .sort((a, b) => b.problem.rating - a.problem.rating || b.at - a.at)[0];

  const history = ratingChanges.map((r) => ({
    date: toIsoDate(new Date(r.ratingUpdateTimeSeconds * 1000)),
    name: r.contestName,
    contestId: r.contestId,
    rating: r.newRating,
    rank: r.rank,
    delta: r.newRating - r.oldRating,
  }));
  // Codeforces seeds new accounts, so the first delta is not a real gain.
  const deltas = history.slice(1).map((h) => h.delta);
  const ranks = history.map((h) => h.rank).filter((r) => r > 0).sort((a, b) => a - b);
  const perContest = history.map((h) => solvedInContest.get(h.contestId)?.size || 0);

  // Recent problems: the latest distinct problems touched, each with its own attempts (newest last).
  const recentIds = [];
  for (let i = chronological.length - 1; i >= 0 && recentIds.length < RECENT_PROBLEMS; i -= 1) {
    const p = chronological[i].problem;
    if (!p) continue;
    const id = cfProblemId(p);
    if (!recentIds.includes(id)) recentIds.push(id);
  }
  const recentSet = new Set(recentIds);
  const attemptsById = new Map();
  for (const s of chronological) {
    if (!s.problem) continue;
    const id = cfProblemId(s.problem);
    if (!recentSet.has(id)) continue;
    if (!attemptsById.has(id)) attemptsById.set(id, []);
    attemptsById.get(id).push({
      status: s.verdict === "OK" ? "Accepted" : cfVerdictLabel(s.verdict || "TESTING"),
      at: s.creationTimeSeconds * 1000,
      type: s.author?.participantType || "PRACTICE",
    });
  }
  const recentProblems = recentIds.map((id) => {
    const p = tried.get(id);
    const attempts = attemptsById.get(id) || [];
    const first = solved.get(id);
    return {
      id,
      name: p.name,
      code: `${p.contestId ?? ""}${p.index}`,
      url: cfProblemUrl(p),
      rating: p.rating ?? null,
      tags: p.tags || [],
      attempts: attempts.slice(-12),
      solved: Boolean(first),
      solvedAt: first ? first.at * 1000 : null,
      lastAt: attempts.length ? attempts[attempts.length - 1].at : null,
      inContest: attempts.some((a) => a.type === "CONTESTANT"),
    };
  });

  const total = submissions.length;
  const firstTry = [...attemptsBefore.entries()].filter(([id, n]) => solved.has(id) && n === 1).length;
  const years = Object.keys(yearMaps).map(Number).sort((a, b) => b - a);

  return {
    success: true,
    platform: "codeforces",
    handle: info.handle,
    name: [info.firstName, info.lastName].filter(Boolean).join(" ") || info.handle,
    avatar: info.titlePhoto || info.avatar || null,
    rating: info.rating ?? null,
    maxRating: info.maxRating ?? null,
    rank: info.rank || "unrated",
    maxRank: info.maxRank || "unrated",
    contribution: info.contribution ?? 0,
    friendOfCount: info.friendOfCount ?? 0,
    registeredAt: info.registrationTimeSeconds ? toIsoDate(new Date(info.registrationTimeSeconds * 1000)) : null,
    solvedCount: solved.size,
    triedCount: tried.size,
    unsolvedCount: tried.size - solved.size,
    firstTryCount: firstTry,
    totalSubmissions: total,
    acceptanceRate: total ? Math.round(((verdicts.OK || 0) / total) * 1000) / 10 : null,
    hardestSolved: hardest
      ? { rating: hardest.problem.rating, name: hardest.problem.name, code: `${hardest.problem.contestId ?? ""}${hardest.problem.index}`, url: cfProblemUrl(hardest.problem) }
      : null,
    solvedHow: {
      contest: how.CONTESTANT || 0,
      practice: how.PRACTICE || 0,
      virtual: how.VIRTUAL || 0,
      unofficial: how.OUT_OF_COMPETITION || 0,
    },
    upsolve: {
      missed: missedInContest.length,
      upsolved: missedInContest.filter((id) => solved.has(id)).length,
    },
    contests: history.length,
    bestRank: ranks.length ? ranks[0] : null,
    medianRank: ranks.length ? ranks[Math.floor((ranks.length - 1) / 2)] : null,
    roundsGained: history.filter((h) => h.delta > 0).length,
    avgSolvedPerContest: perContest.length ? Math.round((perContest.reduce((a, b) => a + b, 0) / perContest.length) * 10) / 10 : null,
    maxGain: deltas.length ? Math.max(...deltas) : null,
    maxDrop: deltas.length ? Math.min(...deltas) : null,
    divisions: Object.entries(count(history, (h) => cfDivision(h.name)))
      .map(([name, n]) => ({ name, count: n }))
      .sort((a, b) => CF_DIVISION_ORDER.indexOf(a.name) - CF_DIVISION_ORDER.indexOf(b.name)),
    verdicts: Object.entries(verdicts)
      .map(([v, n]) => ({ name: cfVerdictLabel(v), count: n }))
      .sort((a, b) => b.count - a.count),
    ratingDistribution: Object.entries(ratingBuckets)
      .map(([rating, n]) => ({ rating, count: n }))
      .sort((a, b) => (a.rating === "Unrated" ? 1 : b.rating === "Unrated" ? -1 : Number(a.rating) - Number(b.rating))),
    letters: Object.entries(letters)
      .map(([letter, n]) => ({ letter, count: n }))
      .sort((a, b) => a.letter.localeCompare(b.letter)),
    tags: Object.entries(tags).map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count),
    languages: Object.entries(languages).map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count),
    ratingHistory: history,
    recentProblems,
    activeYears: years,
    calendarsByYear: Object.fromEntries(years.map((y) => [y, calendarFromMap(yearMaps[y])])),
    calendar: calendarFromMap(calendarMap),
    solvedCalendar: calendarFromMap(solvedMap),
    syncedAt: new Date().toISOString(),
  };
}

export async function getCodeforcesDetails(handle, { forceRefresh = false } = {}) {
  if (!handle || !CF_HANDLE.test(handle.trim())) return { success: false, error: "Invalid Codeforces handle." };
  const name = handle.trim();

  return withCache(`codeforces:${name.toLowerCase()}`, forceRefresh, async () => {
    try {
      const [info] = await cfApi(`user.info?handles=${encodeURIComponent(name)}`);
      const [ratingChanges, submissions] = await Promise.all([
        cfApi(`user.rating?handle=${encodeURIComponent(name)}`).catch(() => null),
        cfApi(`user.status?handle=${encodeURIComponent(name)}`).catch(() => []),
      ]);
      const summary = summarizeCodeforces(info, ratingChanges || [], submissions);
      // Rated, but Codeforces didn't send the rating history this time.
      return { ...summary, ratingHistoryMissing: ratingChanges === null && info.rating != null };
    } catch (err) {
      if (err.isApi) {
        const notFound = /not found/i.test(err.message);
        return { success: false, error: notFound ? `Codeforces user '${name}' not found.` : err.message };
      }
      return networkError("Codeforces", err);
    }
  });
}

/* ------------------------------- CodeChef -------------------------------- */

function parseJsArray(html, variable) {
  const match = html.match(new RegExp(`${variable}\\s*=\\s*(\\[[\\s\\S]*?\\]);`));
  if (!match) return [];
  try {
    return JSON.parse(match[1]);
  } catch {
    return [];
  }
}

function padDate(raw) {
  const [y, m, d] = String(raw).split(/[-\s]/);
  if (!y || !m || !d) return null;
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

const decodeHtml = (t) =>
  String(t || "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#039;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

// The HTML between a heading and the next <h3> (or section end).
function sectionAfter(html, headingRe) {
  const m = html.match(headingRe);
  if (!m) return "";
  const rest = html.slice(m.index + m[0].length);
  const end = rest.search(/<h3[\s>]|<\/section>/i);
  return end < 0 ? rest : rest.slice(0, end);
}

// Learning and practice path cards: a name plus "Completed" or a progress percentage.
function parsePathCards(block) {
  return [...block.matchAll(/<a href=["']?([^"' >]+)["']?[^>]*>\s*<div class=['"]learning__card['"][\s\S]*?<p class=['"]card__title['"]>([^<]+)<\/p>([\s\S]*?)<\/a>/g)].map(
    ([, href, title, rest]) => {
      const pct = rest.match(/width:\s*([0-9.]+)%/);
      const done = /completed__text/.test(rest);
      return {
        name: decodeHtml(title),
        url: href.startsWith("http") ? href : `https://www.codechef.com${href}`,
        progress: done ? 100 : pct ? Number(pct[1]) : 0,
      };
    },
  );
}

/**
 * One rating block (CodeChef rating or DSA rating): value, highest and the two ranks.
 * Returns null when the page has no such block; `rating` is null when it reads "NA".
 */
function parseRatingBlock(block) {
  if (!block) return null;
  const rating = block.match(/class="rating-number"[^>]*>\s*([0-9]+)(\?)?/i);
  const highest = block.match(/Highest Rating\s*([0-9]+)/i);
  // Each rank sits in its own list item: the number, then its label.
  const rank = (label) => {
    const item = block.split(/<li[\s>]/i).find((li) => new RegExp(label, "i").test(li));
    const m = item?.match(/<strong>\s*([0-9]+|Inactive)\s*<\/strong>/i);
    return m ? (/^[0-9]+$/.test(m[1]) ? Number(m[1]) : m[1]) : null;
  };
  const stars = block.match(/class="rating-star">([\s\S]*?)<\/div>/);
  const division = block.match(/\((Div\s*[0-9]+)\)/i);
  return {
    rating: rating ? Number(rating[1]) : null,
    provisional: Boolean(rating?.[2]),
    // CodeChef shows "Highest Rating 0" before the first rated contest.
    highest: highest && Number(highest[1]) > 0 ? Number(highest[1]) : null,
    stars: stars ? (stars[1].match(/&#9733;|★/g) || []).length : 0,
    division: division ? division[1] : null,
    globalRank: rank("Global Rank"),
    countryRank: rank("Country Rank"),
  };
}

/** The HTML of one element, found by id, up to the end of its rank list. */
function ratingBlockById(html, id) {
  return html.match(new RegExp(`id="${id}"[\\s\\S]*?</ul>`, "i"))?.[0] || null;
}

/** A JSON value assigned to `"key":` in the page's settings script, or null. */
function jsonAfterKey(html, key) {
  const start = html.indexOf(`"${key}":`);
  if (start < 0) return null;
  let i = html.indexOf("{", start);
  if (i < 0) return null;
  const from = i;
  let depth = 0;
  let inString = false;
  for (; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      try {
        return JSON.parse(html.slice(from, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Rating history entries as CodeChef lists them, oldest first. */
function codeChefHistory(entries) {
  return (Array.isArray(entries) ? entries : [])
    .filter((r) => r && r.code !== "RATING_SHIFT_TO_ELO_RATING_CODE")
    .map((r) => ({
      date: padDate(r.end_date) || padDate(`${r.getyear}-${r.getmonth}-${r.getday}`),
      name: r.name,
      code: r.code,
      rating: parseInt(r.rating, 10),
      rank: parseInt(r.rank, 10),
    }))
    .filter((r) => r.date && Number.isFinite(r.rating));
}

/** Best, median and latest rank, and rating changes, for one rating history. */
function codeChefRecord(history) {
  const ranks = history.map((h) => h.rank).filter((r) => Number.isFinite(r) && r > 0).sort((a, b) => a - b);
  const deltas = history.slice(1).map((h, i) => h.rating - history[i].rating);
  const latest = history[history.length - 1];
  return {
    bestRank: ranks.length ? ranks[0] : null,
    medianRank: ranks.length ? ranks[Math.floor((ranks.length - 1) / 2)] : null,
    latestRank: latest && Number.isFinite(latest.rank) && latest.rank > 0 ? latest.rank : null,
    lastChange: deltas.length ? deltas[deltas.length - 1] : null,
    // Only real gains and drops: an account that never lost rating has no worst drop.
    maxGain: deltas.some((x) => x > 0) ? Math.max(...deltas) : null,
    maxDrop: deltas.some((x) => x < 0) ? Math.min(...deltas) : null,
  };
}

const CODECHEF_VERDICTS = {
  accepted: "Accepted",
  "wrong answer": "Wrong answer",
  "time limit exceeded": "Time limit",
  "runtime error": "Runtime error",
  "compilation error": "Compilation error",
  "memory limit exceeded": "Memory limit",
  "partially accepted": "Partially accepted",
};

/** When a recent-activity row happened: "18 hours ago" or "09:30 PM 09/12/26" (India time). */
export function parseCodeChefTime(text, now = Date.now()) {
  const t = String(text || "").trim().toLowerCase();
  const rel = t.match(/^(\d+|an?|one)\s*(sec|second|min|minute|hour|hr|day|week)s?\s+ago$/);
  if (rel) {
    const n = /^\d+$/.test(rel[1]) ? Number(rel[1]) : 1;
    const unit = { sec: 1, second: 1, min: 60, minute: 60, hour: 3600, hr: 3600, day: 86400, week: 604800 }[rel[2]];
    return now - n * unit * 1000;
  }
  const abs = t.match(/^(\d{1,2}):(\d{2})\s*(am|pm)\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (abs) {
    const [, hh, mm, ap, dd, mo, yy] = abs;
    let hour = Number(hh) % 12;
    if (ap === "pm") hour += 12;
    const year = yy.length === 2 ? 2000 + Number(yy) : Number(yy);
    // CodeChef shows these in IST (UTC+5:30).
    return Date.UTC(year, Number(mo) - 1, Number(dd), hour, Number(mm)) - 330 * 60 * 1000;
  }
  return null;
}

/** Submissions from CodeChef's recent-activity table, newest first. */
export function parseCodeChefRecent(json, now = Date.now()) {
  const content = json?.content || "";
  return content
    .split(/<tr[\s>]/)
    .slice(1)
    .map((row) => {
      const cells = [...row.matchAll(/<td[^>]*title=['"]([^'"]*)['"]/g)].map((m) => m[1]);
      const link = row.match(/href=['"]\/([^'"/]+)\/problems\/([^'"/]+)['"]/) || row.match(/href=['"]\/problems\/([^'"/]+)['"]/);
      const status = row.match(/<span title=['"]([a-z ]+)['"]/i)?.[1]?.toLowerCase();
      if (!cells.length || !status) return null;
      const at = parseCodeChefTime(cells[0], now);
      const contest = link && link.length === 3 ? link[1] : null;
      const code = link ? link[link.length - 1] : cells[1];
      const score = (cells[2] || "").match(/\(([0-9.]+)\)/);
      return {
        code,
        contest,
        status: CODECHEF_VERDICTS[status] || status.replace(/^\w/, (c) => c.toUpperCase()),
        score: score ? Number(score[1]) : null,
        lang: cells[3] || null,
        at,
      };
    })
    .filter((r) => r && r.code && r.at);
}

/** Recent submissions grouped by problem, newest problem first, attempts oldest first. */
function codeChefRecentProblems(submissions) {
  const order = [];
  const byCode = new Map();
  for (const s of submissions) {
    if (!byCode.has(s.code)) {
      byCode.set(s.code, []);
      order.push(s.code);
    }
    byCode.get(s.code).push(s);
  }
  return order.map((code) => {
    const attempts = [...byCode.get(code)].reverse();
    const firstOk = attempts.find((a) => a.status === "Accepted");
    const contest = attempts.find((a) => a.contest)?.contest || null;
    return {
      id: code,
      code,
      contest,
      url: contest ? `https://www.codechef.com/${contest}/problems/${code}` : `https://www.codechef.com/problems/${code}`,
      attempts: attempts.map((a) => ({ status: a.status, at: a.at, lang: a.lang })),
      solved: Boolean(firstOk),
      solvedAt: firstOk ? firstOk.at : null,
      lastAt: attempts[attempts.length - 1].at,
    };
  });
}

export function parseCodeChefDetails(html, handle, recent = []) {
  const num = (re) => {
    const m = html.match(re);
    return m ? parseInt(m[1], 10) : null;
  };
  const text = (re) => {
    const m = html.match(re);
    return m ? m[1].trim() : null;
  };

  // CP and DSA histories, as the page's rating chart has them; `all_rating` is the older copy of CP.
  const byKind = jsonAfterKey(html, "date_versus_rating") || {};
  const history = codeChefHistory(byKind.all?.length ? byKind.all : parseJsArray(html, "all_rating"));
  const dsaHistory = codeChefHistory(byKind.dsa_monday);

  const daily = parseJsArray(html, "userDailySubmissionsStats");
  const calendarMap = new Map();
  for (const d of daily) {
    const date = padDate(d.date);
    if (date) addToCalendar(calendarMap, date, parseInt(d.value, 10) || 0);
  }
  // CodeChef hides daily submissions from logged-out visitors; fall back to contest days.
  const calendarSource = calendarMap.size ? "submissions" : "contests";
  if (!calendarMap.size) {
    for (const h of history) addToCalendar(calendarMap, h.date);
  }

  // Each rating is read only from its own block, so a DSA rating is never taken for the
  // CodeChef rating. Older pages have a single block without these ids.
  const cpBlock = ratingBlockById(html, "rating-block-all");
  const main = parseRatingBlock(
    cpBlock || (html.includes("rating-block-dsa") ? null : html.match(/<div class="rating-header[\s\S]*?<\/ul>/i)?.[0]),
  );
  const dsaBlock = parseRatingBlock(ratingBlockById(html, "rating-block-dsa[^\"]*"));
  const dsaContests = num(/No\. of DSA Contests Participated:\s*<b>\s*([0-9]+)/i);

  // Problems solved in each contest, as CodeChef lists them under "Contests (N)".
  const contestBlock = sectionAfter(html, /<h3>\s*Contests\s*\(\d+\)\s*<\/h3>/i);
  const contestProblems = [...contestBlock.matchAll(/<h5>([\s\S]*?)<\/h5>\s*<p>([\s\S]*?)<\/p>/g)].map(([, title, list]) => ({
    name: decodeHtml(title.replace(/<[^>]+>/g, "")),
    problems: [...list.matchAll(/<span[^>]*>([^<]+)<\/span>/g)].map((m) => decodeHtml(m[1])).filter(Boolean),
  }));
  const perContest = contestProblems.map((c) => c.problems.length);

  const learningPaths = parsePathCards(sectionAfter(html, /<h3>\s*Learning Paths\s*\(\d+\)\s*<\/h3>/i));
  const practicePaths = parsePathCards(sectionAfter(html, /<h3>\s*Practice Paths\s*\(\d+\)\s*<\/h3>/i));
  const badges = [...html.matchAll(/<div class=['"]badge['"]>[\s\S]*?<img src=['"]([^'"]+)['"][\s\S]*?badge__title['"]>([^<]+)<\/p>\s*<p class=['"]badge__description['"]>([\s\S]*?)<\/p>/g)].map(
    ([, image, title, description]) => ({ name: decodeHtml(title), description: decodeHtml(description.replace(/<[^>]+>/g, "")), image }),
  );

  const yearMaps = {};
  if (calendarSource === "submissions") {
    for (const { date, count } of calendarFromMap(calendarMap)) {
      if (count > 0) addToCalendar((yearMaps[date.slice(0, 4)] ||= new Map()), date, count);
    }
  }
  const years = Object.keys(yearMaps).map(Number).sort((a, b) => b - a);
  const rating = main?.rating ?? null;
  const contests = history.length || num(/Contests\s*\(([0-9]+)\)/i) || 0;
  const dsaRating = dsaBlock?.rating ?? null;
  const dsaCount = dsaHistory.length || dsaContests || 0;

  return {
    success: true,
    platform: "codechef",
    handle,
    name: text(/<h1 class="h2-style"[^>]*>([^<]+)<\/h1>/) || handle,
    country: text(/<span class="user-country-name"[^>]*>([^<]+)<\/span>/),
    institution: text(/Institution:<\/label>\s*<span>([^<]+)<\/span>/i),
    rating,
    highestRating: main?.highest ?? null,
    stars: main?.stars ?? 0,
    division: main?.division ?? null,
    globalRank: main?.globalRank ?? null,
    countryRank: main?.countryRank ?? null,
    problemsSolved: num(/Total Problems Solved:\s*([0-9]+)/i),
    contests,
    // Rated, but the rating history couldn't be read from the profile page.
    ratingHistoryMissing: rating !== null && contests > 0 && history.length === 0,
    ...codeChefRecord(history),
    provisional: main?.provisional ?? false,
    league: text(/class="user-league-container">\s*<img[^>]*alt="([^"]+)"/i),
    // The DSA rating has its own value, ranks and history. Null when the page has no DSA block.
    dsa: dsaBlock
      ? {
          rating: dsaRating,
          highest: dsaBlock.highest,
          provisional: dsaBlock.provisional,
          stars: dsaBlock.stars,
          globalRank: dsaBlock.globalRank,
          countryRank: dsaBlock.countryRank,
          contests: dsaCount,
          ratingHistory: dsaHistory,
          ratingHistoryMissing: dsaRating !== null && dsaCount > 0 && dsaHistory.length === 0,
          ...codeChefRecord(dsaHistory),
        }
      : null,
    contestProblems,
    avgSolvedPerContest: perContest.length ? Math.round((perContest.reduce((a, b) => a + b, 0) / perContest.length) * 10) / 10 : null,
    learningPaths,
    practicePaths,
    badges,
    recentProblems: codeChefRecentProblems(recent),
    ratingHistory: history,
    calendar: calendarFromMap(calendarMap),
    activeYears: years,
    calendarsByYear: Object.fromEntries(years.map((y) => [y, calendarFromMap(yearMaps[y])])),
    calendarSource,
    syncedAt: new Date().toISOString(),
  };
}

export async function getCodeChefDetails(handle, { forceRefresh = false } = {}) {
  if (!isValidCodeChef(handle)) return { success: false, error: "Invalid CodeChef handle." };
  const name = handle.trim().toLowerCase();

  return withCache(`codechef:${name}`, forceRefresh, async () => {
    try {
      const res = await fetch(`https://www.codechef.com/users/${encodeURIComponent(name)}`, {
        headers: { "User-Agent": BROWSER_UA, Accept: "text/html", "Accept-Language": "en-US,en;q=0.9" },
        redirect: "follow",
        signal: timeout(12000),
      });
      if (res.url === "https://www.codechef.com/" || res.status === 404) {
        return { success: false, error: `CodeChef user '${handle}' not found.` };
      }
      if (!res.ok) return { success: false, error: `CodeChef returned HTTP status ${res.status}.` };
      const html = await res.text();
      if (!html.includes("user-details-container")) {
        return { success: false, error: "CodeChef did not return a profile page. Please retry shortly." };
      }
      // Recent submissions come from a separate request; the page still works without them.
      const recentPages = await Promise.all(
        [0, 1].map((page) =>
          fetch(`https://www.codechef.com/recent/user?page=${page}&user_handle=${encodeURIComponent(name)}`, {
            headers: { "User-Agent": BROWSER_UA, Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
            signal: timeout(10000),
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ),
      );
      const now = Date.now();
      const recent = recentPages.flatMap((page) => parseCodeChefRecent(page, now));
      return parseCodeChefDetails(html, handle.trim(), recent);
    } catch (err) {
      return networkError("CodeChef", err);
    }
  });
}

/* ---------------------------- GeeksforGeeks ------------------------------ */

const GFG_LEVELS = ["School", "Basic", "Easy", "Medium", "Hard"];
const GFG_LANGUAGES = {
  cpp: "C++", c: "C", java: "Java", python: "Python", python3: "Python", javascript: "JavaScript",
  csharp: "C#", kotlin: "Kotlin", go: "Go", swift: "Swift", php: "PHP", ruby: "Ruby", scala: "Scala",
  rust: "Rust", typescript: "TypeScript", perl: "Perl",
};
const GFG_RECENT = 20;

const gfgLevel = (name) => GFG_LEVELS.find((l) => String(name).toLowerCase().startsWith(l.toLowerCase())) || null;
export const gfgLanguage = (code) =>
  GFG_LANGUAGES[String(code || "").toLowerCase()] || (code ? String(code).charAt(0).toUpperCase() + String(code).slice(1) : null);
// GeeksforGeeks reports solve times in India time, without a zone.
const gfgTime = (text) => {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/.exec(String(text || ""));
  return m ? Date.parse(`${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}+05:30`) : null;
};
const numOrNull = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

function longestRun(dates) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const date of [...dates].sort()) {
    const ms = Date.parse(`${date}T00:00:00Z`);
    run = prev !== null && ms - prev === 86400000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = ms;
  }
  return best;
}

/**
 * GeeksforGeeks stats from the profile-info API (`info`) and the solved-problem list
 * (`solved`, the `result` of the submissions API: { Level: { id: { slug, pname, lang, user_subtime } } }).
 */
export function summarizeGfg(handle, info, solved, now = Date.now()) {
  const problems = [];
  for (const [levelName, byId] of Object.entries(solved || {})) {
    const level = gfgLevel(levelName);
    for (const [id, p] of Object.entries(byId || {})) {
      if (!p) continue;
      const at = gfgTime(p.user_subtime);
      problems.push({
        id,
        name: p.pname || p.slug || "Problem",
        slug: p.slug || null,
        url: p.slug ? `https://www.geeksforgeeks.org/problems/${p.slug}/1` : null,
        level,
        lang: gfgLanguage(p.lang),
        date: at ? String(p.user_subtime).slice(0, 10) : null,
        at,
      });
    }
  }
  problems.sort((a, b) => (b.at || 0) - (a.at || 0));

  const thisYear = new Date(now + 330 * 60000).getUTCFullYear();
  const levels = GFG_LEVELS.map((name) => {
    const list = problems.filter((p) => p.level === name);
    return {
      key: name.toLowerCase(),
      name,
      count: list.length,
      thisYear: list.filter((p) => p.date?.startsWith(String(thisYear))).length,
      lastAt: list.find((p) => p.at)?.at ?? null,
    };
  });

  const languages = new Map();
  for (const p of problems) if (p.lang) languages.set(p.lang, (languages.get(p.lang) || 0) + 1);

  const all = new Map();
  const yearMaps = {};
  for (const p of problems) {
    if (!p.date) continue;
    addToCalendar(all, p.date);
    const y = Number(p.date.slice(0, 4));
    addToCalendar((yearMaps[y] ||= new Map()), p.date);
  }
  const years = Object.keys(yearMaps).map(Number).sort((a, b) => b - a);
  const calendar = calendarFromMap(all);
  const bestDay = calendar.reduce((best, d) => (!best || d.count > best.count ? d : best), null);

  // Solves in each of the last 12 months, oldest first.
  const today = new Date(now + 330 * 60000);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11 + i, 1));
    const key = d.toISOString().slice(0, 7);
    return { key, count: problems.filter((p) => p.date?.startsWith(key)).length };
  });

  const total = numOrNull(info?.total_problems_solved);
  const instituteRank = numOrNull(info?.institute_rank);
  const created = info?.created_date ? String(info.created_date).slice(0, 10) : null;

  return {
    success: true,
    platform: "geeksforgeeks",
    handle,
    name: info?.name || null,
    memberSince: /^\d{4}-\d{2}-\d{2}$/.test(created || "") ? created : null,
    codingScore: numOrNull(info?.score),
    monthlyScore: numOrNull(info?.monthly_score),
    problemsSolved: total ?? problems.length,
    instituteName: info?.institute_name || null,
    instituteRank: instituteRank && instituteRank > 0 ? instituteRank : null,
    potdStreak: numOrNull(info?.pod_solved_current_streak_incl_timemachine ?? info?.pod_solved_current_streak) || 0,
    potdLongestStreak: numOrNull(info?.pod_solved_longest_streak) || 0,
    articles: numOrNull(info?.total_articles_published) || 0,
    levels,
    languages: [...languages.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    recentProblems: problems.slice(0, GFG_RECENT).map(({ date: _date, ...p }) => p),
    months,
    activeDays: calendar.length,
    longestRun: longestRun(calendar.map((d) => d.date)),
    bestDay,
    activeYears: years,
    calendarsByYear: Object.fromEntries(years.map((y) => [y, calendarFromMap(yearMaps[y])])),
    calendar,
    syncedAt: new Date(now).toISOString(),
  };
}

export async function getGfgDetails(handle, { forceRefresh = false } = {}) {
  if (!isValidGfg(handle)) return { success: false, error: "Invalid GeeksforGeeks handle." };
  const name = handle.trim().toLowerCase();

  return withCache(`gfg:${name}`, forceRefresh, async () => {
    try {
      const [infoRes, subRes] = await Promise.all([
        fetch(`https://authapi.geeksforgeeks.org/api-get/user-profile-info/?handle=${encodeURIComponent(name)}`, {
          headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
          signal: timeout(12000),
        }).catch(() => null),
        fetch("https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/", {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": BROWSER_UA },
          body: JSON.stringify({ handle: name, page_id: 1 }),
          signal: timeout(12000),
        }).catch(() => null),
      ]);
      const infoJson = infoRes?.ok ? await infoRes.json().catch(() => null) : null;
      const subJson = subRes?.ok ? await subRes.json().catch(() => null) : null;
      let info = infoJson?.data || null;
      const solved = subJson?.status === "success" ? subJson.result || {} : null;

      // The profile-info API is newer; fall back to the profile page when it fails.
      if (!info) {
        const profile = await getGfgProfile(name, { forceRefresh });
        if (!profile.success) return solved ? summarizeGfg(name, null, solved) : profile;
        info = {
          score: profile.score,
          monthly_score: profile.monthlyScore,
          total_problems_solved: profile.problemsSolved,
          institute_name: profile.instituteName,
          institute_rank: profile.instituteRank,
          pod_solved_current_streak: profile.currentStreak,
          pod_solved_longest_streak: profile.longestStreak,
        };
      }
      return summarizeGfg(name, info, solved || {});
    } catch (err) {
      return networkError("GeeksforGeeks", err);
    }
  });
}

/* -------------------------------- GitHub --------------------------------- */

// Each GitHub load spends several API requests, so results are kept longer than for other platforms.
const GITHUB_CACHE_TTL_MS = 20 * 60 * 1000;

export function parseGitHubContributions(html) {
  const counts = new Map();
  for (const m of html.matchAll(/<tool-tip[^>]*for="(contribution-day-component-[\d-]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = m[2].match(/^([\d,]+)\s+contribution/);
    counts.set(m[1], n ? parseInt(n[1].replace(/,/g, ""), 10) : 0);
  }
  const days = [];
  for (const m of html.matchAll(/<td[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g)) {
    const id = m[0].match(/id="([^"]+)"/)?.[1];
    const level = parseInt(m[0].match(/data-level="(\d)"/)?.[1] || "0", 10);
    const count = counts.has(id) ? counts.get(id) : level;
    days.push({ date: m[1], count });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

const decodeEntities = (text) =>
  String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .trim();

/** Pinned repositories ("owner/name") and achievements from a GitHub profile page. */
export function parseGitHubProfile(html) {
  const pinned = [];
  for (const block of String(html || "").split("pinned-item-list-item-content").slice(1)) {
    const m = /href="\/([^/"]+\/[^/"]+)"[^>]*>\s*<span class="repo"/.exec(block);
    if (m && !pinned.includes(m[1])) pinned.push(m[1]);
  }
  const achievements = [];
  // The sidebar repeats for small screens; keep the first copy of each.
  for (const m of String(html || "").matchAll(
    /<a href="[^"]*achievement=([\w-]+)[^"]*"[^>]*>\s*<img src="([^"]+)"[^>]*alt="Achievement: ([^"]+)"[^>]*>(?:\s*<span[^>]*achievement-tier-label[^>]*>\s*x(\d+))?/g,
  )) {
    if (achievements.some((a) => a.slug === m[1])) continue;
    achievements.push({ slug: m[1], name: decodeEntities(m[3]), image: m[2], tier: m[4] ? Number(m[4]) : null });
  }
  return { pinned, achievements };
}

const repoInfo = (r) => ({
  name: r.name,
  fullName: r.full_name,
  url: r.html_url,
  description: r.description || "",
  language: r.language || null,
  stars: r.stargazers_count || 0,
  forks: r.forks_count || 0,
  isFork: Boolean(r.fork),
  pushedAt: r.pushed_at || null,
});

/**
 * GitHub stats from the REST user and repo lists, the contribution calendars
 * (`lastYear` plus one per calendar year in `years`), the profile page and search counts.
 */
export function summarizeGitHub({ user, repos = [], lastYear = [], years = {}, profile = {}, search = {} }, now = Date.now()) {
  const login = user.login;
  const ownRepos = repos.filter((r) => !r.fork);
  const languages = new Map();
  for (const r of ownRepos) if (r.language) languages.set(r.language, (languages.get(r.language) || 0) + 1);

  const streaks = computeStreaks(lastYear, new Date(now));
  const busiest = lastYear.reduce((best, d) => (d.count > (best?.count || 0) ? d : best), null);
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
  for (const d of lastYear) weekdayTotals[new Date(`${d.date}T00:00:00Z`).getUTCDay()] += d.count;

  const activeYears = Object.keys(years)
    .map(Number)
    .filter((y) => years[y].some((d) => d.count > 0))
    .sort((a, b) => b - a);
  const yearTotals = Object.fromEntries(
    Object.keys(years).map((y) => [y, years[y].reduce((sum, d) => sum + d.count, 0)]),
  );

  // Pinned repositories first, in the owner's order; otherwise the most recently pushed of their own.
  const byName = new Map(repos.map((r) => [r.full_name?.toLowerCase(), r]));
  const pinned = (profile.pinned || []).map((full) => {
    const r = byName.get(full.toLowerCase());
    return r ? repoInfo(r) : { name: full.split("/")[1], fullName: full, url: `https://github.com/${full}`, description: "", language: null, stars: null, forks: null, isFork: false, pushedAt: null };
  });
  const showcase = pinned.length
    ? pinned
    : [...ownRepos].sort((a, b) => new Date(b.pushed_at || 0) - new Date(a.pushed_at || 0)).slice(0, 6).map(repoInfo);

  // Pull requests to repositories the user doesn't own.
  const prItems = search.prs?.items || [];
  const outside = new Map();
  for (const pr of prItems) {
    const repo = String(pr.repository_url || "").split("/").slice(-2).join("/");
    if (!repo || repo.split("/")[0].toLowerCase() === login.toLowerCase()) continue;
    const entry = outside.get(repo) || { repo, url: `https://github.com/${repo}`, prs: 0, merged: 0, lastAt: null };
    entry.prs += 1;
    if (pr.pull_request?.merged_at) entry.merged += 1;
    if (!entry.lastAt || pr.created_at > entry.lastAt) entry.lastAt = pr.created_at;
    outside.set(repo, entry);
  }
  const prTotal = search.prs?.total ?? null;
  const allPrsListed = prTotal !== null && prItems.length >= prTotal;

  return {
    success: true,
    platform: "github",
    handle: login,
    name: user.name || login,
    avatar: user.avatar_url || null,
    bio: user.bio || "",
    company: user.company || null,
    location: user.location || null,
    blog: user.blog || null,
    createdAt: user.created_at ? user.created_at.slice(0, 10) : null,
    followers: user.followers || 0,
    following: user.following || 0,
    publicRepos: user.public_repos || 0,
    publicGists: user.public_gists || 0,
    ownRepos: ownRepos.length,
    forkedRepos: repos.length - ownRepos.length,
    stars: ownRepos.reduce((s, r) => s + (r.stargazers_count || 0), 0),
    forks: ownRepos.reduce((s, r) => s + (r.forks_count || 0), 0),
    totalContributions: lastYear.reduce((sum, d) => sum + d.count, 0),
    currentStreak: streaks.current,
    longestStreak: streaks.longest,
    activeDays: streaks.activeDays,
    busiestDay: busiest,
    weekdayTotals,
    languages: [...languages.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    repos: showcase,
    reposArePinned: pinned.length > 0,
    achievements: profile.achievements || [],
    collaboration: {
      commits: search.commits ?? null,
      pullRequests: prTotal,
      // Merged counts only when every pull request came back in the one page fetched.
      merged: allPrsListed ? prItems.filter((pr) => pr.pull_request?.merged_at).length : null,
      issues: search.issues ?? null,
      reviews: search.reviews ?? null,
    },
    contributedTo: [...outside.values()].sort((a, b) => b.prs - a.prs || String(b.lastAt).localeCompare(String(a.lastAt))),
    activeYears,
    yearTotals,
    calendarsByYear: Object.fromEntries(activeYears.map((y) => [y, years[y].filter((d) => d.count > 0)])),
    calendar: lastYear,
    syncedAt: new Date(now).toISOString(),
  };
}

const MAX_GITHUB_YEARS = 8;

async function fetchGitHubCalendar(login, from, to) {
  const range = from ? `?from=${from}&to=${to}` : "";
  const res = await fetch(`https://github.com/users/${encodeURIComponent(login)}/contributions${range}`, {
    headers: { "User-Agent": BROWSER_UA, Accept: "text/html" },
    signal: timeout(12000),
  }).catch(() => null);
  return res?.ok ? parseGitHubContributions(await res.text()) : null;
}

async function githubSearch(kind, query, perPage = 1) {
  const res = await fetch(`https://api.github.com/search/${kind}?q=${encodeURIComponent(query)}&per_page=${perPage}`, {
    headers: githubApiHeaders(),
    signal: timeout(10000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const json = await res.json().catch(() => null);
  return json && typeof json.total_count === "number" ? json : null;
}

export async function getGitHubDetails(handle, { forceRefresh = false } = {}) {
  if (!isValidGitHub(handle)) return { success: false, error: "Invalid GitHub handle." };
  const login = handle.trim();

  return withCache(`github:${login.toLowerCase()}`, forceRefresh, async () => {
    try {
      const userRes = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, {
        headers: githubApiHeaders(),
        signal: timeout(10000),
      });
      if (userRes.status === 404) return { success: false, error: `GitHub user '${login}' not found.` };
      if (isGitHubRateLimited(userRes)) {
        return { success: false, rateLimited: true, error: gitHubRateLimitMessage(userRes) };
      }
      if (!userRes.ok) return { success: false, error: `GitHub API responded with status ${userRes.status}.` };
      const user = await userRes.json();
      const name = user.login;

      const thisYear = new Date().getUTCFullYear();
      const firstYear = Math.max(Number(String(user.created_at || thisYear).slice(0, 4)) || thisYear, thisYear - MAX_GITHUB_YEARS + 1);
      const yearList = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);

      const [reposRes, profileRes, lastYear, yearCalendars, prs, issues, reviews, commits] = await Promise.all([
        fetch(`https://api.github.com/users/${encodeURIComponent(name)}/repos?per_page=100&sort=pushed&type=owner`, {
          headers: githubApiHeaders(),
          signal: timeout(10000),
        }).catch(() => null),
        fetch(`https://github.com/${encodeURIComponent(name)}`, {
          headers: { "User-Agent": BROWSER_UA, Accept: "text/html" },
          signal: timeout(12000),
        }).catch(() => null),
        fetchGitHubCalendar(name),
        Promise.all(yearList.map((y) => fetchGitHubCalendar(name, `${y}-01-01`, `${y}-12-31`))),
        githubSearch("issues", `author:${name} type:pr`, 100),
        githubSearch("issues", `author:${name} type:issue`),
        githubSearch("issues", `reviewed-by:${name} type:pr -author:${name}`),
        githubSearch("commits", `author:${name}`),
      ]);

      const repos = reposRes?.ok ? await reposRes.json().catch(() => []) : [];
      const profile = profileRes?.ok ? parseGitHubProfile(await profileRes.text()) : {};
      const years = {};
      yearList.forEach((y, i) => {
        if (yearCalendars[i]) years[y] = yearCalendars[i].filter((d) => d.date.startsWith(String(y)));
      });

      return summarizeGitHub({
        user,
        repos: Array.isArray(repos) ? repos : [],
        lastYear: lastYear || [],
        years,
        profile,
        search: {
          prs: prs ? { total: prs.total_count, items: prs.items || [] } : null,
          issues: issues?.total_count ?? null,
          reviews: reviews?.total_count ?? null,
          commits: commits?.total_count ?? null,
        },
      });
    } catch (err) {
      return networkError("GitHub", err);
    }
  }, { ttl: GITHUB_CACHE_TTL_MS });
}

/* --------------------------- Combined activity --------------------------- */

export const DETAIL_LOADERS = {
  leetcode: getLeetCodeDetails,
  codeforces: getCodeforcesDetails,
  codechef: getCodeChefDetails,
  geeksforgeeks: getGfgDetails,
  github: getGitHubDetails,
};

/**
 * Sums every connected platform's full calendar into one cumulative calendar.
 * `handles` maps platform id -> handle. Each day carries:
 *   count        all activity (submissions, solved problems, contributions)
 *   submissions  problem-solving attempts only (no GitHub, no CodeChef contest-day fallback)
 *   problemCount different problems known to be solved
 *   platforms    per-platform breakdown of `count`
 *   solvedUnknown  platforms that don't show everything solved that day, which makes
 *                  `problemCount` a minimum; left out when there are none
 */
export async function getCombinedActivity(handles = {}, { forceRefresh = false } = {}) {
  const entries = Object.entries(DETAIL_LOADERS).filter(([platform]) => (handles[platform] || "").trim());
  const results = await Promise.all(
    entries.map(async ([platform, load]) => {
      try {
        return [platform, await load(handles[platform].trim(), { forceRefresh })];
      } catch (err) {
        return [platform, { success: false, error: err?.message || String(err) }];
      }
    }),
  );

  const days = new Map();
  const dayFor = (date) => {
    if (!days.has(date)) days.set(date, { date, count: 0, submissions: 0, problemCount: 0, platforms: {} });
    return days.get(date);
  };

  const sources = {};
  for (const [platform, details] of results) {
    if (!details?.success) {
      sources[platform] = { success: false, error: details?.error || "Unavailable." };
      continue;
    }
    sources[platform] = {
      success: true,
      handle: details.handle,
      syncedAt: details.syncedAt,
      calendarSource: details.calendarSource || "submissions",
    };
    for (const { date, count } of details.calendar || []) {
      if (!count) continue;
      const day = dayFor(date);
      day.count += count;
      day.platforms[platform] = (day.platforms[platform] || 0) + count;
    }
    for (const { date, submissions, solved, exact } of practiceDays(platform, details)) {
      const day = dayFor(date);
      day.submissions += submissions;
      day.problemCount += solved;
      if (!exact) (day.solvedUnknown ||= []).push(platform);
    }
  }

  const calendar = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    success: true,
    calendar,
    totals: {
      activity: calendar.reduce((s, d) => s + d.count, 0),
      submissions: calendar.reduce((s, d) => s + d.submissions, 0),
      problems: calendar.reduce((s, d) => s + d.problemCount, 0),
      activeDays: calendar.length,
    },
    sources,
    syncedAt: new Date().toISOString(),
  };
}
