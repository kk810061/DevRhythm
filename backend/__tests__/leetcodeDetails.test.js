import { afterEach, describe, expect, it, vi } from "vitest";
import { getLeetCodeDetails } from "../src/services/platformDetailsService.js";

const day = (iso) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const json = (body) => ({ ok: true, status: 200, json: async () => body });

afterEach(() => vi.unstubAllGlobals());

describe("getLeetCodeDetails", () => {
  it("returns beats, unsolved counts, recent attempts and yearly heatmaps", async () => {
    const fetchMock = vi.fn(async (_url, init) => {
      const { query } = JSON.parse(init.body);
      if (query.includes("query extras")) {
        return json({
          data: {
            matchedUser: { y2025: { submissionCalendar: JSON.stringify({ [day("2025-03-04")]: 2 }) } },
            q0: { titleSlug: "stuck-one", difficulty: "Hard", topicTags: [{ name: "Graph" }] },
            q1: { titleSlug: "two-sum", difficulty: "Easy", topicTags: [{ name: "Array" }] },
          },
        });
      }
      return json({
        data: {
          matchedUser: {
            username: "lcUser",
            profile: {},
            submitStatsGlobal: {
              acSubmissionNum: [
                { difficulty: "All", count: 1, submissions: 1 },
                { difficulty: "Easy", count: 1, submissions: 1 },
              ],
              totalSubmissionNum: [
                { difficulty: "All", count: 2, submissions: 4 },
                { difficulty: "Easy", count: 1, submissions: 2 },
              ],
            },
            userCalendar: { activeYears: [2025], submissionCalendar: "{}" },
            problemsSolvedBeatsStats: [{ difficulty: "Easy", percentage: 40.5 }],
            tagProblemCounts: { advanced: [{ tagName: "Dynamic Programming", problemsSolved: 1 }] },
          },
          recentAcSubmissionList: [{ title: "Two Sum", titleSlug: "two-sum", timestamp: String(day("2026-12-02")) }],
          recentSubmissionList: [
            { title: "Stuck One", titleSlug: "stuck-one", timestamp: String(day("2026-12-03")), statusDisplay: "Time Limit Exceeded", lang: "cpp" },
            { title: "Two Sum", titleSlug: "two-sum", timestamp: String(day("2026-12-02")), statusDisplay: "Accepted", lang: "cpp" },
            { title: "Two Sum", titleSlug: "two-sum", timestamp: String(day("2026-12-01")), statusDisplay: "Wrong Answer", lang: "cpp" },
          ],
          userProfileUserQuestionProgressV2: {
            numFailedQuestions: [{ difficulty: "EASY", count: 0 }, { difficulty: "HARD", count: 1 }],
            totalQuestionBeatsPercentage: 33.3,
          },
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const d = await getLeetCodeDetails("lcUser", { forceRefresh: true });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(d.beats).toEqual({ all: 33.3, easy: 40.5, medium: null, hard: null });
    expect(d.unsolved).toEqual({ all: 1, easy: 0, medium: 0, hard: 1 });
    expect(d.acceptanceByDifficulty.easy).toBe(50);
    expect(d.topics).toEqual([{ name: "Dynamic Programming", solved: 1, level: "advanced" }]);
    expect(d.calendarsByYear).toEqual({ 2025: [{ date: "2025-03-04", count: 2 }] });

    const [stuck, twoSum] = d.recentProblems;
    expect(stuck).toMatchObject({ slug: "stuck-one", solved: false, difficulty: "Hard", topics: ["Graph"] });
    expect(twoSum).toMatchObject({ slug: "two-sum", solved: true, difficulty: "Easy" });
    expect(twoSum.attempts.map((a) => a.status)).toEqual(["Wrong Answer", "Accepted"]);
  });
});
