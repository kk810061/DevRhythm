const DAY_MS = 24 * 60 * 60 * 1000;

export function todayKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function daysBetween(fromKey, toKey) {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / DAY_MS);
}

function plain(growth) {
  const g = growth?.toObject ? growth.toObject() : { ...(growth || {}) };
  return {
    dailyGoal: Number(g.dailyGoal) || 2,
    currentStreak: Number(g.currentStreak) || 0,
    longestStreak: Number(g.longestStreak) || 0,
    lastActiveDate: g.lastActiveDate || null,
    todayDate: g.todayDate || null,
    todayCompletedCount: Number(g.todayCompletedCount) || 0,
    dailyChallengeDate: g.dailyChallengeDate || null,
  };
}

// The stored record as the client should see it today: today's count resets on a new day,
// and a streak with a missed day is reported as 0.
export function presentGrowth(growth, today = todayKey()) {
  const g = plain(growth);
  const inactiveDays = g.lastActiveDate ? daysBetween(g.lastActiveDate, today) : null;
  const streakAlive = inactiveDays !== null && inactiveDays <= 1;
  return {
    dailyGoal: g.dailyGoal,
    currentStreak: streakAlive ? g.currentStreak : 0,
    longestStreak: g.longestStreak,
    lastActiveDate: g.lastActiveDate,
    todayCompletedCount: g.todayDate === today ? g.todayCompletedCount : 0,
    dailyChallengeCompleted: g.dailyChallengeDate === today,
    streakAtRisk: inactiveDays !== 0,
  };
}

// Applies a logged activity of `count` items to the stored record.
export function applyActivity(growth, count, { today = todayKey(), dailyChallenge = false } = {}) {
  const g = plain(growth);
  const inactiveDays = g.lastActiveDate ? daysBetween(g.lastActiveDate, today) : null;

  if (inactiveDays !== 0) {
    g.currentStreak = inactiveDays === 1 ? g.currentStreak + 1 : 1;
  }
  g.longestStreak = Math.max(g.longestStreak, g.currentStreak);
  g.lastActiveDate = today;
  g.todayCompletedCount = (g.todayDate === today ? g.todayCompletedCount : 0) + count;
  g.todayDate = today;
  if (dailyChallenge) g.dailyChallengeDate = today;
  return g;
}
