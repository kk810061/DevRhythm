import { describe, expect, it } from "vitest";
import { computePracticeStreak, dateKey } from "./practiceStreak.js";

const today = new Date(2026, 11, 15); // 15 Dec 2026, local midnight
const daysAgo = (n) => {
  const d = new Date(today);
  d.setDate(d.getDate() - n);
  return dateKey(d);
};
const from = (entries) => {
  const map = new Map(entries.map(([n, value]) => [daysAgo(n), value]));
  return (key) => map.get(key) || 0;
};

describe("computePracticeStreak", () => {
  it("counts a run that includes today", () => {
    const s = computePracticeStreak(from([[0, 2], [1, 1], [2, 3], [4, 1]]), today);
    expect(s.current).toBe(3);
    expect(s.solvedToday).toBe(true);
  });

  it("keeps a streak alive when only today is still empty", () => {
    const s = computePracticeStreak(from([[1, 1], [2, 1]]), today);
    expect(s.current).toBe(2);
    expect(s.solvedToday).toBe(false);
  });

  it("reports the best run with its dates and submissions", () => {
    const solved = from([[2, 1], [10, 1], [11, 2], [12, 1], [13, 1]]);
    const submissions = from([[2, 3], [10, 4], [11, 5], [12, 1], [13, 2]]);
    const s = computePracticeStreak(solved, today, { submissionsOn: submissions });
    expect(s.current).toBe(0);
    expect(s.best).toEqual({ days: 4, start: daysAgo(13), end: daysAgo(10), submissions: 12, solved: 5 });
  });

  it("prefers the most recent run on a tie and handles a run ending today", () => {
    const s = computePracticeStreak(from([[0, 1], [1, 1], [5, 1], [6, 1]]), today);
    expect(s.best).toMatchObject({ days: 2, start: daysAgo(1), end: daysAgo(0) });
  });

  it("has no best streak without activity", () => {
    const s = computePracticeStreak(() => 0, today);
    expect(s.best).toBeNull();
    expect(s.recent).toHaveLength(14);
  });
});
