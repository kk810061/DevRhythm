// What a platform's details say about each day of practice. The home page and the weekly AI
// review both count from here, so submissions are never passed off as solved problems.

// CodeChef dates its days in India time.
const indiaDay = (at) => new Date(at + 330 * 60 * 1000).toISOString().slice(0, 10);

/** Some profiles hide their daily activity; a missing day must not read as "did nothing". */
export function isDailyActivityPublic(platform, details) {
  if (platform === "leetcode") return details.calendarSource === "submissions";
  if (platform === "codechef") return details.calendarSource !== "contests";
  return true;
}

/** Returns (date, submissions) => { solved, exact } for one platform. */
function solvedCounter(platform, details) {
  // GeeksforGeeks lists solved problems only.
  if (platform === "geeksforgeeks") return (_date, submissions) => ({ solved: submissions, exact: true });

  if (platform === "codechef") {
    const attemptsByDay = new Map();
    for (const p of details.recentProblems || []) {
      for (const a of p.attempts) {
        const date = indiaDay(a.at);
        if (!attemptsByDay.has(date)) attemptsByDay.set(date, []);
        attemptsByDay.get(date).push({ code: p.code, ok: a.status === "Accepted" });
      }
    }
    // The recent list leaves out some practice, so a day is exact only if the list accounts
    // for every submission in that day's total.
    return (date, submissions) => {
      const attempts = attemptsByDay.get(date) || [];
      return { solved: new Set(attempts.filter((a) => a.ok).map((a) => a.code)).size, exact: attempts.length === submissions };
    };
  }

  const solved = new Map((details.solvedCalendar || []).map((d) => [d.date, d.count]));
  const isExact =
    platform === "leetcode" && details.calendarSource === "submissions"
      ? (date) => Boolean(details.solvedExactFrom) && date >= details.solvedExactFrom
      : () => true;
  return (date) => ({ solved: solved.get(date) || 0, exact: isExact(date) });
}

/**
 * Days with problem-solving practice: [{ date, submissions, solved, exact }].
 *   submissions  every attempt, right or wrong (a GeeksforGeeks solve counts as one)
 *   solved       different problems known to be solved that day
 *   exact        false when the platform doesn't show everything, so `solved` is a minimum
 * GitHub contributions and CodeChef's contest-day fallback aren't submissions and are left out.
 */
export function practiceDays(platform, details) {
  if (platform === "github" || (platform === "codechef" && !isDailyActivityPublic(platform, details))) return [];

  const submissionsByDay = new Map((details.calendar || []).filter((d) => d.count > 0).map((d) => [d.date, d.count]));
  // A platform's daily totals can lag behind its list of solved problems.
  for (const d of details.solvedCalendar || []) {
    if (d.count > (submissionsByDay.get(d.date) || 0)) submissionsByDay.set(d.date, d.count);
  }
  const count = solvedCounter(platform, details);
  return [...submissionsByDay]
    .map(([date, submissions]) => ({ date, submissions, ...count(date, submissions) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
