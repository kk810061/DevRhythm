import { describe, expect, it } from "vitest";
import { applyActivity, presentGrowth } from "../src/utils/growth.js";

describe("growth streak tracking", () => {
  it("starts a streak at 1 and extends it on consecutive days", () => {
    let g = applyActivity({}, 2, { today: "2026-12-01" });
    expect(g).toMatchObject({ currentStreak: 1, longestStreak: 1, todayCompletedCount: 2 });
    g = applyActivity(g, 1, { today: "2026-12-01" });
    expect(g).toMatchObject({ currentStreak: 1, todayCompletedCount: 3 });
    g = applyActivity(g, 1, { today: "2026-12-02" });
    expect(g).toMatchObject({ currentStreak: 2, longestStreak: 2, todayCompletedCount: 1 });
  });

  it("restarts the streak after a missed day but keeps the longest", () => {
    const g = applyActivity({ currentStreak: 5, longestStreak: 5, lastActiveDate: "2026-12-01" }, 1, { today: "2026-12-04" });
    expect(g).toMatchObject({ currentStreak: 1, longestStreak: 5 });
  });

  it("presents today's view: resets today's count and expired streaks", () => {
    const stored = { currentStreak: 4, longestStreak: 9, lastActiveDate: "2026-12-01", todayDate: "2026-12-01", todayCompletedCount: 3, dailyChallengeDate: "2026-12-01" };
    expect(presentGrowth(stored, "2026-12-01")).toMatchObject({ currentStreak: 4, todayCompletedCount: 3, dailyChallengeCompleted: true, streakAtRisk: false });
    expect(presentGrowth(stored, "2026-12-02")).toMatchObject({ currentStreak: 4, todayCompletedCount: 0, dailyChallengeCompleted: false, streakAtRisk: true });
    expect(presentGrowth(stored, "2026-12-03")).toMatchObject({ currentStreak: 0, longestStreak: 9 });
  });
});
