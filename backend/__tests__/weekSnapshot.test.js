import { describe, expect, it } from "vitest";
import { buildWeekSnapshot } from "../src/utils/weekSnapshot.js";

const today = "2026-12-23";
const at = (date) => Date.parse(`${date}T10:00:00Z`);

const codeforces = {
  success: true,
  handle: "secret_handle",
  name: "Secret Name",
  solvedCount: 50,
  calendar: [{ date: "2026-12-20", count: 9 }],
  solvedCalendar: [
    { date: "2026-12-09", count: 100 }, // before both weeks
    { date: "2026-12-10", count: 2 }, // first day of the previous week
    { date: "2026-12-16", count: 1 }, // last day of the previous week
    { date: "2026-12-17", count: 3 }, // first day of this week
    { date: "2026-12-23", count: 1 },
  ],
  ratingHistory: [
    { date: "2026-10-01", name: "Old round", rating: 1200, rank: 9 },
    { date: "2026-12-20", name: "New round", rating: 1260, rank: 4 },
  ],
  recentProblems: [
    { name: "Two Paths", rating: 1400, tags: ["graphs", "dp", "trees", "dfs"], attempts: [{}, {}], solved: false, lastAt: at("2026-12-20") },
    { name: "Ancient", solved: true, attempts: [{}], lastAt: at("2026-12-01") },
  ],
};

describe("weekly snapshot", () => {
  it("counts this week and the one before without overlap", () => {
    const { totals, platforms, weekStart } = buildWeekSnapshot({ codeforces }, { today });
    expect(weekStart).toBe("2026-12-17");
    expect(platforms.codeforces).toMatchObject({ problemsSolvedThisWeek: 4, problemsSolvedLastWeek: 3, submissionsThisWeek: 9 });
    expect(totals).toMatchObject({ problems: 4, previousProblems: 3, submissions: 9, activeDays: 1, contributions: null });
  });

  it("never counts CodeChef submissions as solved problems", () => {
    const attempt = (status, time) => ({ status, at: Date.parse(`${time}+05:30`) });
    const codechef = {
      success: true,
      calendarSource: "submissions",
      calendar: [{ date: "2026-12-16", count: 1 }, { date: "2026-12-23", count: 3 }],
      recentProblems: [
        { code: "AAA", solved: true, attempts: [attempt("Wrong answer", "2026-12-23T01:00:00"), attempt("Accepted", "2026-12-23T01:10:00")] },
        { code: "BBB", solved: true, attempts: [attempt("Accepted", "2026-12-23T20:00:00")] },
      ],
      ratingHistory: [{ date: "2026-12-23", name: "Starters 1", rating: 1200, rank: 5 }],
      contestProblems: [{ name: "Starters 1", problems: ["A", "B"] }],
    };
    // The list accounts for all 3 submissions this week, but not for last week's.
    const full = buildWeekSnapshot({ codechef }, { today });
    expect(full.totals).toMatchObject({ problems: 2, previousProblems: null, submissions: 3, previousSubmissions: 1 });
    expect(full.platforms.codechef.contestsLast28Days[0].problemsSolved).toBe(2);

    // 12 practice submissions the list leaves out: how many were solved isn't known.
    codechef.calendar.push({ date: "2026-12-20", count: 12 });
    const partial = buildWeekSnapshot({ codechef }, { today, dailyGoal: 2 });
    expect(partial).toMatchObject({ solvedFrom: [], solvedUnknown: ["codechef"], goal: null });
    expect(partial.totals).toMatchObject({ problems: null, previousProblems: null, submissions: 15 });
  });

  it("compares LeetCode weeks only when both hold solved problems", () => {
    const leetcode = {
      success: true,
      calendarSource: "submissions",
      calendar: [{ date: "2026-12-10", count: 12 }, { date: "2026-12-19", count: 5 }, { date: "2026-12-22", count: 10 }],
      solvedCalendar: [{ date: "2026-12-10", count: 12 }, { date: "2026-12-19", count: 5 }, { date: "2026-12-22", count: 1 }],
      solvedExactFrom: "2026-12-19",
    };
    const { totals, goal } = buildWeekSnapshot({ leetcode }, { today, dailyGoal: 2 });
    expect(totals).toMatchObject({ problems: 6, previousProblems: null, submissions: 15, previousSubmissions: 12 });
    expect(goal).toBe("The daily goal of 2 solved was reached on 1 of the 7 days.");
    // The accepted list doesn't reach back to the 19th.
    expect(buildWeekSnapshot({ leetcode: { ...leetcode, solvedExactFrom: "2026-12-20" } }, { today }).totals.problems).toBeNull();
  });

  it("keeps only recent problems and contests, with the rating change", () => {
    const { platforms } = buildWeekSnapshot({ codeforces }, { today });
    expect(platforms.codeforces.problemsTouchedThisWeek).toEqual([
      { name: "Two Paths", solved: false, attempts: 2, difficulty: 1400, tags: ["graphs", "dp", "trees"] },
    ]);
    expect(platforms.codeforces.contestsLast28Days).toEqual([
      { name: "New round", date: "2026-12-20", rating: 1260, ratingChange: 60, rank: 4 },
    ]);
  });

  it("treats hidden and failed platforms as unknown, not zero", () => {
    const snapshot = buildWeekSnapshot({
      leetcode: { success: true, calendarSource: "hidden", calendar: [], solved: { all: 10 } },
      codechef: { success: true, calendarSource: "contests", calendar: [{ date: today, count: 1 }] },
      geeksforgeeks: { success: false, error: "down" },
    }, { today });
    expect(snapshot.totals).toEqual({
      problems: null, previousProblems: null, submissions: null, previousSubmissions: null, contributions: null, activeDays: null,
    });
    expect(snapshot.hidden).toEqual(["leetcode", "codechef"]);
    expect(snapshot.solvedFrom).toEqual([]);
    expect(snapshot.platforms.leetcode).not.toHaveProperty("problemsTouchedThisWeek");
    expect(snapshot.unavailable).toEqual(["geeksforgeeks"]);
  });

  it("counts GitHub as contributions, never as problems", () => {
    const { totals } = buildWeekSnapshot({ github: { success: true, calendar: [{ date: today, count: 7 }] } }, { today });
    expect(totals).toMatchObject({ problems: null, submissions: null, contributions: 7, activeDays: 1 });
  });

  it("never includes the user's name or handle", () => {
    expect(JSON.stringify(buildWeekSnapshot({ codeforces }, { today }))).not.toMatch(/secret/i);
  });
});
