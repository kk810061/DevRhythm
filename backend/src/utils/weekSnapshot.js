// Reduces the full platform stats to what the weekly summary needs. Every number the page
// shows is worked out here; the AI only writes about them.
import { todayKey } from "./growth.js";
import { isDailyActivityPublic, practiceDays } from "./practiceDays.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RECENT = 20;

const daysBefore = (key, days) => todayKey(new Date(Date.parse(`${key}T00:00:00Z`) - days * DAY_MS));

const within = (calendar, from, to) => calendar.filter((d) => d.count > 0 && d.date >= from && d.date <= to);
const sum = (days) => days.reduce((total, d) => total + d.count, 0);

/**
 * Different problems solved per day between two dates, or null when the platform doesn't show
 * enough to know. Submissions are never passed off as solved problems.
 */
function solvedDays(platform, details, from, to) {
  const days = practiceDays(platform, details).filter((d) => d.date >= from && d.date <= to);
  return days.every((d) => d.exact) ? days.map(({ date, solved }) => ({ date, count: solved })) : null;
}

const topicsOf = (p) => p.tags || p.topics || [];

function recentProblems(details, from) {
  return (details.recentProblems || [])
    .filter((p) => {
      const at = p.lastAt || p.at || p.solvedAt;
      return at && todayKey(new Date(at)) >= from;
    })
    .slice(0, MAX_RECENT)
    .map((p) => ({
      name: p.title || p.name || p.code || p.id,
      // GeeksforGeeks lists solved problems only, so it has no `solved` flag.
      solved: p.solved ?? true,
      attempts: p.attempts?.length || undefined,
      difficulty: p.difficulty || p.level || p.rating || undefined,
      tags: topicsOf(p).length ? topicsOf(p).slice(0, 3) : undefined,
    }));
}

function recentContests(details, from) {
  const history = details.ratingHistory || [];
  // CodeChef lists the problems solved in each contest separately, by contest name.
  const solvedIn = new Map((details.contestProblems || []).map((c) => [c.name, c.problems.length]));
  return history
    .map((h, i) => ({
      name: h.name,
      date: h.date,
      rating: h.rating,
      ratingChange: i > 0 ? h.rating - history[i - 1].rating : null,
      rank: h.rank ?? null,
      problemsSolved: h.solved ?? solvedIn.get(h.name),
    }))
    .filter((h) => h.date >= from);
}

const OVERALL = {
  leetcode: (d) => ({
    solved: d.solved,
    triedButUnsolved: d.unsolved,
    acceptanceRatePercent: d.acceptanceRate,
    contestRating: d.contest?.rating ?? null,
  }),
  codeforces: (d) => ({
    solved: d.solvedCount,
    triedButUnsolved: d.unsolvedCount,
    rating: d.rating,
    maxRating: d.maxRating,
    rank: d.rank,
  }),
  codechef: (d) => ({ solved: d.problemsSolved, rating: d.rating, highestRating: d.highestRating, stars: d.stars }),
  geeksforgeeks: (d) => ({ solved: d.problemsSolved, codingScore: d.codingScore, dailyProblemStreak: d.potdStreak }),
  github: (d) => ({ contributionsLastYear: d.totalContributions, currentStreakDays: d.currentStreak }),
};

/**
 * `details` maps platform id -> its details result (failed ones are listed as unavailable).
 * `hidden` lists platforms whose daily activity isn't public; the totals leave out both.
 * `totals.problems` counts different problems solved, on the platforms in `solvedFrom` only.
 * `solvedUnknown` lists the ones that show how much was submitted but not what was solved.
 * `totals.submissions` counts every attempt, right or wrong. A previous-week total is null
 * unless it covers the same platforms in the same way, so the two can always be compared.
 * Weeks are the 7 days ending today and the 7 before that, in UTC.
 */
export function buildWeekSnapshot(details, { dailyGoal = null, today = todayKey() } = {}) {
  const weekStart = daysBefore(today, 6);
  const previousStart = daysBefore(today, 13);
  const previousEnd = daysBefore(today, 7);
  const monthStart = daysBefore(today, 27);

  const platforms = {};
  const unavailable = [];
  const hidden = [];
  const solvedFrom = [];
  const solvedUnknown = [];
  const solvedByDate = new Map();
  let previousProblems = 0;
  const activeDates = new Set();
  const totals = { problems: null, previousProblems: null, submissions: null, previousSubmissions: null, contributions: null, activeDays: null };

  for (const [platform, data] of Object.entries(details)) {
    if (!data?.success) {
      unavailable.push(platform);
      continue;
    }
    for (const d of within(data.calendar || [], weekStart, today)) activeDates.add(d.date);

    const entry = { overall: OVERALL[platform](data) };
    if (platform === "github") {
      entry.contributionsThisWeek = sum(within(data.calendar || [], weekStart, today));
      entry.contributionsLastWeek = sum(within(data.calendar || [], previousStart, previousEnd));
      totals.contributions = entry.contributionsThisWeek;
    } else {
      if (isDailyActivityPublic(platform, data)) {
        if (platform !== "geeksforgeeks") {
          entry.submissionsThisWeek = sum(within(data.calendar || [], weekStart, today));
          entry.submissionsLastWeek = sum(within(data.calendar || [], previousStart, previousEnd));
          totals.submissions = (totals.submissions ?? 0) + entry.submissionsThisWeek;
          totals.previousSubmissions = (totals.previousSubmissions ?? 0) + entry.submissionsLastWeek;
        }
        const solved = solvedDays(platform, data, weekStart, today);
        if (solved) {
          solvedFrom.push(platform);
          for (const d of solved) solvedByDate.set(d.date, (solvedByDate.get(d.date) || 0) + d.count);
          entry.problemsSolvedThisWeek = sum(solved);
          totals.problems = (totals.problems ?? 0) + entry.problemsSolvedThisWeek;

          const before = solvedDays(platform, data, previousStart, previousEnd);
          if (before) entry.problemsSolvedLastWeek = sum(before);
          previousProblems = before && previousProblems !== null ? previousProblems + sum(before) : null;
        } else {
          solvedUnknown.push(platform);
          entry.problemsSolvedThisWeek = "unknown: only the number of submissions is public";
        }
      } else {
        hidden.push(platform);
        entry.dailyActivity = "not public, so this week's activity is unknown";
      }
      const touched = recentProblems(data, weekStart);
      // On a hidden platform an empty list would read as "solved nothing".
      if (touched.length || !hidden.includes(platform)) entry.problemsTouchedThisWeek = touched;
      entry.contestsLast28Days = recentContests(data, monthStart);
    }
    platforms[platform] = entry;
  }
  if (totals.problems !== null) totals.previousProblems = previousProblems;
  // A finished sentence, so the AI can't misread it. Platforms that couldn't be counted could
  // only add to these days, so the count is then a minimum.
  let goal = null;
  if (dailyGoal && totals.problems !== null) {
    const days = [...solvedByDate.values()].filter((count) => count >= dailyGoal).length;
    const isMinimum = solvedUnknown.length + hidden.length + unavailable.length > 0;
    goal = `The daily goal of ${dailyGoal} solved was reached on ${isMinimum ? "at least " : ""}${days} of the 7 days.`;
  }
  if (totals.problems !== null || totals.submissions !== null || totals.contributions !== null) totals.activeDays = activeDates.size;

  return { weekStart, weekEnd: today, goal, totals, solvedFrom, solvedUnknown, platforms, unavailable, hidden };
}
