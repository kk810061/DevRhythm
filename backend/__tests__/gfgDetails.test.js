import { describe, it, expect } from "vitest";
import { summarizeGfg, gfgLanguage } from "../src/services/platformDetailsService.js";

const NOW = Date.parse("2026-12-17T12:00:00Z");

const info = {
  name: "Test Coder",
  created_date: "2024-03-05 01:38:42",
  institute_name: "Example Institute",
  score: 140,
  monthly_score: 11,
  total_problems_solved: 6,
  institute_rank: 264,
  pod_solved_longest_streak: 4,
  pod_solved_global_longest_streak: 1963,
  pod_solved_current_streak: 0,
  pod_solved_current_streak_incl_timemachine: 2,
  total_articles_published: 0,
};

const solved = {
  Basic: {
    1: { slug: "sum-array", pname: "Sum of Array", lang: "cpp", user_subtime: "2026-12-05 19:58:54" },
    2: { slug: "max-element", pname: "Max Element", lang: "python3", user_subtime: "2026-12-04 10:00:00" },
  },
  Easy: {
    3: { slug: "reverse-list", pname: "Reverse a List", lang: "cpp", user_subtime: "2026-12-03 23:30:00" },
    4: { slug: "two-sum", pname: "Two Sum", lang: "cpp", user_subtime: "2025-06-01 09:00:00" },
  },
  Medium: {
    5: { slug: "lru-cache", pname: "LRU Cache", lang: "java", user_subtime: "2026-12-05 08:00:00" },
  },
  Hard: {
    6: { slug: "n-queens", pname: "N Queens", lang: "cpp", user_subtime: "2025-06-02 22:15:00" },
  },
};

describe("summarizeGfg", () => {
  const r = summarizeGfg("tester", info, solved, NOW);

  it("reads the profile figures", () => {
    expect(r).toMatchObject({
      success: true,
      platform: "geeksforgeeks",
      name: "Test Coder",
      memberSince: "2024-03-05",
      codingScore: 140,
      monthlyScore: 11,
      problemsSolved: 6,
      instituteName: "Example Institute",
      instituteRank: 264,
      potdStreak: 2,
      potdLongestStreak: 4,
    });
  });

  it("counts every level, with this year's solves and the latest solve", () => {
    expect(r.levels.map((l) => [l.name, l.count, l.thisYear])).toEqual([
      ["School", 0, 0],
      ["Basic", 2, 2],
      ["Easy", 2, 1],
      ["Medium", 1, 1],
      ["Hard", 1, 0],
    ]);
    expect(r.levels[0].lastAt).toBeNull();
    // Solve times are India time.
    expect(r.levels[1].lastAt).toBe(Date.parse("2026-12-05T14:28:54Z"));
  });

  it("lists recent solves newest first with links and languages", () => {
    expect(r.recentProblems.map((p) => p.name)).toEqual([
      "Sum of Array",
      "LRU Cache",
      "Max Element",
      "Reverse a List",
      "N Queens",
      "Two Sum",
    ]);
    expect(r.recentProblems[0]).toMatchObject({
      level: "Basic",
      lang: "C++",
      url: "https://www.geeksforgeeks.org/problems/sum-array/1",
    });
    expect(r.languages).toEqual([
      { name: "C++", count: 4 },
      { name: "Java", count: 1 },
      { name: "Python", count: 1 },
    ]);
  });

  it("builds yearly heatmaps, runs and the monthly trend", () => {
    expect(r.activeYears).toEqual([2026, 2025]);
    expect(r.calendarsByYear[2026]).toEqual([
      { date: "2026-12-03", count: 1 },
      { date: "2026-12-04", count: 1 },
      { date: "2026-12-05", count: 2 },
    ]);
    expect(r.activeDays).toBe(5);
    expect(r.longestRun).toBe(3);
    expect(r.bestDay).toEqual({ date: "2026-12-05", count: 2 });
    expect(r.months).toHaveLength(12);
    expect(r.months[11]).toEqual({ key: "2026-12", count: 4 });
    expect(r.months[0].key).toBe("2026-01");
  });

  it("handles a new account with nothing solved", () => {
    const empty = summarizeGfg("newbie", { score: 0, total_problems_solved: 0, institute_rank: 0 }, {}, NOW);
    expect(empty.problemsSolved).toBe(0);
    expect(empty.instituteRank).toBeNull();
    expect(empty.levels.every((l) => l.count === 0)).toBe(true);
    expect(empty.recentProblems).toEqual([]);
    expect(empty.activeYears).toEqual([]);
    expect(empty.longestRun).toBe(0);
    expect(empty.bestDay).toBeNull();
    expect(empty.potdStreak).toBe(0);
  });

  it("names GeeksforGeeks language codes", () => {
    expect(gfgLanguage("cpp")).toBe("C++");
    expect(gfgLanguage("python3")).toBe("Python");
    expect(gfgLanguage("csharp")).toBe("C#");
    expect(gfgLanguage("zig")).toBe("Zig");
    expect(gfgLanguage("")).toBeNull();
  });
});
