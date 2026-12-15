// Detailed, per-platform statistics for the Platforms page.
// Every result carries `calendar`: [{ date: "YYYY-MM-DD", count }] for the heatmap,
// plus stats that only make sense for that platform.

import { isValidHandle as isValidLeetCode } from "./leetcodeService.js";
import { isValidHandle as isValidCodeChef } from "./codechefService.js";
import { isValidHandle as isValidGfg, getGfgProfile } from "./gfgService.js";
import { isValidHandle as isValidGitHub } from "./githubService.js";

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

function withCache(key, forceRefresh, loader) {
  const now = Date.now();
  const hit = cache.get(key);
  if (!forceRefresh && hit && now - hit.timestamp < CACHE_TTL_MS) {
    return Promise.resolve({ ...hit.data, cached: true });
  }
  return loader().then((data) => {
    if (data?.success) cache.set(key, { timestamp: now, data });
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

      // Problems solved per day, for practice stats. The calendar counts every submission,
      // retries included. LeetCode publishes only the latest 20 accepted submissions, so the
      // days those cover use distinct accepted problems; earlier days keep submission counts.
      let solvedCalendar = calendar;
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
        const exact = (date) => oldestDay && (complete ? date >= oldestDay : date > oldestDay);
        solvedCalendar = calendar
          .map(({ date, count }) => ({ date, count: exact(date) ? solvedByDay.get(date)?.size || 0 : count }))
          .filter((d) => d.count > 0);
      }

      const acceptedSubs = ac.all?.submissions || 0;
      const totalSubs = total.all?.submissions || 0;

      const tags = ["advanced", "intermediate", "fundamental"].flatMap((level) =>
        (user.tagProblemCounts?.[level] || []).map((t) => ({ name: t.tagName, solved: t.problemsSolved, level }))
      );

      const contest = json.data?.userContestRanking;
      const history = (json.data?.userContestRankingHistory || [])
        .filter((h) => h.attended)
        .map((h) => ({
          date: toIsoDate(new Date(h.contest.startTime * 1000)),
          name: h.contest.title,
          rating: Math.round(h.rating),
          rank: h.ranking,
          solved: h.problemsSolved,
          total: h.totalProblems,
        }));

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
        contest: contest
          ? {
              rating: Math.round(contest.rating),
              globalRank: contest.globalRanking,
              totalParticipants: contest.totalParticipants,
              topPercentage: contest.topPercentage,
              attended: contest.attendedContestsCount,
              badge: contest.badge?.name || null,
              // A rank of 0 means LeetCode has no rank for that contest.
              bestRank: history.some((h) => h.rank > 0) ? Math.min(...history.filter((h) => h.rank > 0).map((h) => h.rank)) : null,
            }
          : null,
        ratingHistory: history,
        calendar,
        solvedCalendar,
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

export async function getCodeforcesDetails(handle, { forceRefresh = false } = {}) {
  if (!handle || !CF_HANDLE.test(handle.trim())) return { success: false, error: "Invalid Codeforces handle." };
  const name = handle.trim();

  return withCache(`codeforces:${name.toLowerCase()}`, forceRefresh, async () => {
    try {
      const [info] = await cfApi(`user.info?handles=${encodeURIComponent(name)}`);
      const [ratingChanges, submissions] = await Promise.all([
        cfApi(`user.rating?handle=${encodeURIComponent(name)}`).catch(() => []),
        cfApi(`user.status?handle=${encodeURIComponent(name)}`).catch(() => []),
      ]);

      const calendarMap = new Map();
      const verdicts = {};
      const languages = {};
      const solved = new Map();
      for (const s of submissions) {
        addToCalendar(calendarMap, toIsoDate(new Date(s.creationTimeSeconds * 1000)));
        const verdict = s.verdict || "TESTING";
        verdicts[verdict] = (verdicts[verdict] || 0) + 1;
        if (verdict === "OK" && s.problem) {
          const id = `${s.problem.contestId ?? s.problem.problemsetName}-${s.problem.index}`;
          if (!solved.has(id)) {
            solved.set(id, s.problem);
            const lang = (s.programmingLanguage || "Other").replace(/\s*\(.*\)$/, "");
            languages[lang] = (languages[lang] || 0) + 1;
          }
        }
      }

      // Each distinct problem counts once, on the day it was first accepted.
      const solvedMap = new Map();
      const firstAccepted = new Map();
      for (const s of submissions) {
        if (s.verdict !== "OK" || !s.problem) continue;
        const id = `${s.problem.contestId ?? s.problem.problemsetName}-${s.problem.index}`;
        const ts = s.creationTimeSeconds;
        if (!firstAccepted.has(id) || ts < firstAccepted.get(id)) firstAccepted.set(id, ts);
      }
      for (const ts of firstAccepted.values()) addToCalendar(solvedMap, toIsoDate(new Date(ts * 1000)));

      const ratingBuckets = {};
      const tags = {};
      for (const p of solved.values()) {
        const bucket = p.rating ? String(p.rating) : "Unrated";
        ratingBuckets[bucket] = (ratingBuckets[bucket] || 0) + 1;
        for (const t of p.tags || []) tags[t] = (tags[t] || 0) + 1;
      }

      const history = ratingChanges.map((r) => ({
        date: toIsoDate(new Date(r.ratingUpdateTimeSeconds * 1000)),
        name: r.contestName,
        rating: r.newRating,
        rank: r.rank,
        delta: r.newRating - r.oldRating,
      }));
      // Codeforces seeds new accounts, so the first delta is not a real gain.
      const deltas = history.slice(1).map((h) => h.delta);

      const label = (v) => ({ OK: "Accepted", WRONG_ANSWER: "Wrong answer", TIME_LIMIT_EXCEEDED: "Time limit", MEMORY_LIMIT_EXCEEDED: "Memory limit", RUNTIME_ERROR: "Runtime error", COMPILATION_ERROR: "Compilation error" }[v] || v.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()));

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
        totalSubmissions: submissions.length,
        acceptanceRate: submissions.length ? Math.round(((verdicts.OK || 0) / submissions.length) * 1000) / 10 : null,
        contests: history.length,
        bestRank: history.length ? Math.min(...history.map((h) => h.rank)) : null,
        maxGain: deltas.length ? Math.max(...deltas) : null,
        maxDrop: deltas.length ? Math.min(...deltas) : null,
        verdicts: Object.entries(verdicts)
          .map(([v, count]) => ({ name: label(v), count }))
          .sort((a, b) => b.count - a.count),
        ratingDistribution: Object.entries(ratingBuckets)
          .map(([rating, count]) => ({ rating, count }))
          .sort((a, b) => (a.rating === "Unrated" ? 1 : b.rating === "Unrated" ? -1 : Number(a.rating) - Number(b.rating))),
        tags: Object.entries(tags).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 12),
        languages: Object.entries(languages).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        ratingHistory: history,
        calendar: calendarFromMap(calendarMap),
        solvedCalendar: calendarFromMap(solvedMap),
        syncedAt: new Date().toISOString(),
      };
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

export function parseCodeChefDetails(html, handle) {
  const num = (re) => {
    const m = html.match(re);
    return m ? parseInt(m[1], 10) : null;
  };
  const text = (re) => {
    const m = html.match(re);
    return m ? m[1].trim() : null;
  };

  const ratings = parseJsArray(html, "all_rating");
  const history = ratings
    .map((r) => ({
      date: padDate(r.end_date) || padDate(`${r.getyear}-${r.getmonth}-${r.getday}`),
      name: r.name,
      code: r.code,
      rating: parseInt(r.rating, 10),
      rank: parseInt(r.rank, 10),
    }))
    .filter((r) => r.date && Number.isFinite(r.rating));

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

  const starText = text(/class="rating-star">([\s\S]*?)<\/div>/);
  const stars = starText ? (starText.match(/&#9733;|★/g) || []).length : 0;
  const rankValue = (label) => {
    const m = html.match(new RegExp(`<strong>\\s*([0-9]+|Inactive)\\s*</strong>[\\s\\S]{0,120}?${label}`, "i"));
    return m ? m[1] : null;
  };

  const deltas = history.slice(1).map((h, i) => h.rating - history[i].rating);

  return {
    success: true,
    platform: "codechef",
    handle,
    name: text(/<h1 class="h2-style"[^>]*>([^<]+)<\/h1>/) || handle,
    country: text(/<span class="user-country-name">([^<]+)<\/span>/),
    institution: text(/Institution:<\/label>\s*<span>([^<]+)<\/span>/i),
    rating: num(/class="rating-number"[^>]*>\s*([0-9]+)/i),
    highestRating: num(/Highest Rating\s*([0-9]+)/i),
    stars,
    division: text(/\((Div\s*[0-9]+)\)/i),
    globalRank: rankValue("Global Rank"),
    countryRank: rankValue("Country Rank"),
    problemsSolved: num(/Total Problems Solved:\s*([0-9]+)/i),
    contests: num(/Contests\s*\(([0-9]+)\)/i) ?? history.length,
    bestRank: history.length ? Math.min(...history.map((h) => h.rank).filter(Number.isFinite)) : null,
    maxGain: deltas.length ? Math.max(...deltas) : null,
    maxDrop: deltas.length ? Math.min(...deltas) : null,
    ratingHistory: history,
    calendar: calendarFromMap(calendarMap),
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
      return parseCodeChefDetails(html, handle.trim());
    } catch (err) {
      return networkError("CodeChef", err);
    }
  });
}

/* ---------------------------- GeeksforGeeks ------------------------------ */

const GFG_LEVELS = ["School", "Basic", "Easy", "Medium", "Hard"];

export async function getGfgDetails(handle, { forceRefresh = false } = {}) {
  if (!isValidGfg(handle)) return { success: false, error: "Invalid GeeksforGeeks handle." };
  const name = handle.trim().toLowerCase();

  return withCache(`gfg:${name}`, forceRefresh, async () => {
    try {
      const [profile, subRes] = await Promise.all([
        getGfgProfile(name, { forceRefresh }),
        fetch("https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/", {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": BROWSER_UA },
          body: JSON.stringify({ handle: name, page_id: 1 }),
          signal: timeout(12000),
        }).catch(() => null),
      ]);
      if (!profile.success) return profile;

      const levels = Object.fromEntries(GFG_LEVELS.map((l) => [l, 0]));
      const calendarMap = new Map();
      const recent = [];
      const subData = subRes?.ok ? await subRes.json().catch(() => null) : null;
      if (subData?.status === "success" && subData.result) {
        for (const [difficulty, problems] of Object.entries(subData.result)) {
          const level = GFG_LEVELS.find((l) => difficulty.toLowerCase().startsWith(l.toLowerCase())) || difficulty;
          const list = Object.values(problems || {});
          levels[level] = (levels[level] || 0) + list.length;
          for (const p of list) {
            if (!p?.user_subtime) continue;
            const date = String(p.user_subtime).slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}$/.test(date)) addToCalendar(calendarMap, date);
            recent.push({ title: p.pname || "Problem", level, date });
          }
        }
      }
      recent.sort((a, b) => b.date.localeCompare(a.date));
      const calendar = calendarFromMap(calendarMap);

      return {
        success: true,
        platform: "geeksforgeeks",
        handle: profile.handle,
        codingScore: profile.score,
        monthlyScore: profile.monthlyScore,
        problemsSolved: profile.problemsSolved,
        instituteRank: profile.instituteRank && profile.instituteRank !== "—" ? profile.instituteRank : null,
        instituteName: profile.instituteName || null,
        potdStreak: profile.currentStreak || 0,
        potdLongestStreak: profile.longestStreak || 0,
        levels: GFG_LEVELS.map((l) => ({ name: l, count: levels[l] || 0 })),
        activeDays: calendar.length,
        recentProblems: recent.slice(0, 8),
        calendar,
        syncedAt: new Date().toISOString(),
      };
    } catch (err) {
      return networkError("GeeksforGeeks", err);
    }
  });
}

/* -------------------------------- GitHub --------------------------------- */

const GITHUB_HEADERS = {
  Accept: "application/vnd.github.v3+json",
  "User-Agent": "DevRhythm/1.0 (Developer Stats Dashboard)",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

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

export async function getGitHubDetails(handle, { forceRefresh = false } = {}) {
  if (!isValidGitHub(handle)) return { success: false, error: "Invalid GitHub handle." };
  const login = handle.trim();

  return withCache(`github:${login.toLowerCase()}`, forceRefresh, async () => {
    try {
      const userRes = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, {
        headers: GITHUB_HEADERS,
        signal: timeout(10000),
      });
      if (userRes.status === 404) return { success: false, error: `GitHub user '${login}' not found.` };
      if (userRes.status === 403) return { success: false, error: "GitHub API rate limit reached. Please try again later." };
      if (!userRes.ok) return { success: false, error: `GitHub API responded with status ${userRes.status}.` };
      const user = await userRes.json();

      const [reposRes, contribRes, eventsRes] = await Promise.all([
        fetch(`https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed&type=owner`, {
          headers: GITHUB_HEADERS,
          signal: timeout(10000),
        }).catch(() => null),
        fetch(`https://github.com/users/${encodeURIComponent(login)}/contributions`, {
          headers: { "User-Agent": BROWSER_UA, Accept: "text/html" },
          signal: timeout(10000),
        }).catch(() => null),
        fetch(`https://api.github.com/users/${encodeURIComponent(login)}/events/public?per_page=100`, {
          headers: GITHUB_HEADERS,
          signal: timeout(10000),
        }).catch(() => null),
      ]);

      const repos = reposRes?.ok ? await reposRes.json() : [];
      const ownRepos = Array.isArray(repos) ? repos.filter((r) => !r.fork) : [];
      const languages = {};
      for (const r of ownRepos) {
        if (r.language) languages[r.language] = (languages[r.language] || 0) + 1;
      }

      const calendar = contribRes?.ok ? parseGitHubContributions(await contribRes.text()) : [];
      const streaks = computeStreaks(calendar);
      const totalContributions = calendar.reduce((sum, d) => sum + d.count, 0);
      const busiest = calendar.reduce((best, d) => (d.count > (best?.count || 0) ? d : best), null);
      const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
      for (const d of calendar) weekdayTotals[new Date(`${d.date}T00:00:00Z`).getUTCDay()] += d.count;

      const events = eventsRes?.ok ? await eventsRes.json() : [];
      const activity = { commits: 0, pullRequests: 0, issues: 0, reviews: 0, reposCreated: 0 };
      for (const e of Array.isArray(events) ? events : []) {
        if (e.type === "PushEvent") activity.commits += e.payload?.size || e.payload?.commits?.length || 1;
        else if (e.type === "PullRequestEvent" && e.payload?.action === "opened") activity.pullRequests += 1;
        else if (e.type === "IssuesEvent" && e.payload?.action === "opened") activity.issues += 1;
        else if (e.type === "PullRequestReviewEvent") activity.reviews += 1;
        else if (e.type === "CreateEvent" && e.payload?.ref_type === "repository") activity.reposCreated += 1;
      }

      return {
        success: true,
        platform: "github",
        handle: user.login,
        name: user.name || user.login,
        avatar: user.avatar_url || null,
        bio: user.bio || "",
        company: user.company || null,
        location: user.location || null,
        createdAt: user.created_at ? user.created_at.slice(0, 10) : null,
        followers: user.followers || 0,
        following: user.following || 0,
        publicRepos: user.public_repos || 0,
        publicGists: user.public_gists || 0,
        stars: ownRepos.reduce((s, r) => s + (r.stargazers_count || 0), 0),
        forks: ownRepos.reduce((s, r) => s + (r.forks_count || 0), 0),
        totalContributions,
        currentStreak: streaks.current,
        longestStreak: streaks.longest,
        activeDays: streaks.activeDays,
        busiestDay: busiest,
        weekdayTotals,
        languages: Object.entries(languages).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        topRepos: [...ownRepos]
          .sort((a, b) => b.stargazers_count - a.stargazers_count || new Date(b.pushed_at) - new Date(a.pushed_at))
          .slice(0, 6)
          .map((r) => ({
            name: r.name,
            url: r.html_url,
            description: r.description || "",
            language: r.language,
            stars: r.stargazers_count,
            forks: r.forks_count,
            pushedAt: r.pushed_at ? r.pushed_at.slice(0, 10) : null,
          })),
        recentActivity: activity,
        calendar,
        syncedAt: new Date().toISOString(),
      };
    } catch (err) {
      return networkError("GitHub", err);
    }
  });
}

/* --------------------------- Combined activity --------------------------- */

const DETAIL_LOADERS = {
  leetcode: getLeetCodeDetails,
  codeforces: getCodeforcesDetails,
  codechef: getCodeChefDetails,
  geeksforgeeks: getGfgDetails,
  github: getGitHubDetails,
};

// Which daily series counts as problem-solving practice for each platform.
// GitHub contributions count as activity but not as problems.
function practiceCalendar(platform, details) {
  if (platform === "github") return [];
  if (platform === "codeforces" || platform === "leetcode") return details.solvedCalendar || details.calendar || [];
  if (platform === "codechef" && details.calendarSource === "contests") return [];
  return details.calendar || [];
}

/**
 * Sums every connected platform's full calendar into one cumulative calendar.
 * `handles` maps platform id -> handle. Each day carries:
 *   count        all activity (submissions, solved problems, contributions)
 *   problemCount problem-solving practice only (no GitHub, no CodeChef contest-day fallback)
 *   platforms    per-platform breakdown of `count`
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
    if (!days.has(date)) days.set(date, { date, count: 0, problemCount: 0, platforms: {} });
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
    for (const { date, count } of practiceCalendar(platform, details)) {
      if (count) dayFor(date).problemCount += count;
    }
  }

  const calendar = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    success: true,
    calendar,
    totals: {
      activity: calendar.reduce((s, d) => s + d.count, 0),
      problems: calendar.reduce((s, d) => s + d.problemCount, 0),
      activeDays: calendar.length,
    },
    sources,
    syncedAt: new Date().toISOString(),
  };
}
