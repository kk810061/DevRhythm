// Streaks from a per-day practice record.
// `solvedOn(dateKey)` returns problems solved that day, `submissionsOn(dateKey)` the
// submissions made that day; `today` is a local Date at midnight.

export function dateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shift(today, days) {
  const d = new Date(today);
  d.setDate(d.getDate() + days);
  return d;
}

export function computePracticeStreak(solvedOn, today, { submissionsOn = () => 0, lookbackDays = 365 } = {}) {
  const keyAt = (offset) => dateKey(shift(today, -offset));
  const active = (offset) => solvedOn(keyAt(offset)) > 0;

  // A streak is still alive if today has nothing yet but yesterday did.
  const solvedToday = active(0);
  let current = 0;
  for (let offset = solvedToday ? 0 : 1; offset <= lookbackDays && active(offset); offset += 1) current += 1;

  // Longest run in the lookback window; on a tie the most recent run wins.
  let best = null;
  let runStart = null;
  for (let offset = lookbackDays; offset >= -1; offset -= 1) {
    if (offset >= 0 && active(offset)) {
      if (runStart === null) runStart = offset;
      continue;
    }
    if (runStart !== null) {
      const length = runStart - offset;
      if (!best || length >= best.days) best = { days: length, from: runStart, to: offset + 1 };
      runStart = null;
    }
  }

  let bestStreak = null;
  if (best) {
    let submissions = 0;
    let solved = 0;
    for (let offset = best.from; offset >= best.to; offset -= 1) {
      submissions += submissionsOn(keyAt(offset));
      solved += solvedOn(keyAt(offset));
    }
    bestStreak = { days: best.days, start: keyAt(best.from), end: keyAt(best.to), submissions, solved };
  }

  const recent = [];
  for (let offset = 13; offset >= 0; offset -= 1) recent.push({ date: keyAt(offset), solved: solvedOn(keyAt(offset)) });

  return { current, solvedToday, best: bestStreak, recent };
}
