import { afterEach, describe, expect, it, vi } from "vitest";
import { getCombinedActivity } from "../src/services/platformDetailsService.js";

const day = (iso) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const json = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });

afterEach(() => vi.unstubAllGlobals());

describe("getCombinedActivity", () => {
  it("sums full calendars across platforms instead of a few recent submissions", async () => {
    const leetcodeCalendar = { [day("2026-12-01")]: 4, [day("2026-12-02")]: 2 };
    const cfSubmissions = [
      // Two attempts at A on 12-01 (one accepted), A accepted again on 12-02, B accepted on 12-02.
      { creationTimeSeconds: day("2026-12-01"), verdict: "WRONG_ANSWER", problem: { contestId: 1, index: "A" } },
      { creationTimeSeconds: day("2026-12-01") + 60, verdict: "OK", problem: { contestId: 1, index: "A" } },
      { creationTimeSeconds: day("2026-12-02"), verdict: "OK", problem: { contestId: 1, index: "A" } },
      { creationTimeSeconds: day("2026-12-02") + 60, verdict: "OK", problem: { contestId: 1, index: "B" } },
    ];

    vi.stubGlobal("fetch", vi.fn(async (url) => {
      const u = String(url);
      if (u.includes("leetcode.com/graphql")) {
        return json({
          data: {
            matchedUser: {
              username: "lcUser",
              profile: {},
              submitStatsGlobal: { acSubmissionNum: [], totalSubmissionNum: [] },
              userCalendar: { submissionCalendar: JSON.stringify(leetcodeCalendar) },
            },
          },
        });
      }
      if (u.includes("user.info")) return json({ status: "OK", result: [{ handle: "cfUser" }] });
      if (u.includes("user.rating")) return json({ status: "OK", result: [] });
      if (u.includes("user.status")) return json({ status: "OK", result: cfSubmissions });
      throw new Error(`Unexpected fetch ${u}`);
    }));

    const result = await getCombinedActivity(
      { leetcode: "lcUser", codeforces: "cfUser" },
      { forceRefresh: true },
    );

    expect(result.success).toBe(true);
    const byDate = Object.fromEntries(result.calendar.map((d) => [d.date, d]));
    // Activity: LC submissions + all CF submissions.
    expect(byDate["2026-12-01"].count).toBe(4 + 2);
    expect(byDate["2026-12-02"].count).toBe(2 + 2);
    expect(byDate["2026-12-01"].submissions).toBe(4 + 2);
    // Solved: CF problems on their first accepted day only. LC lists no accepted problems here,
    // so its submissions aren't called solved and the count is marked as a minimum.
    expect(byDate["2026-12-01"]).toMatchObject({ problemCount: 1, solvedUnknown: ["leetcode"] });
    expect(byDate["2026-12-02"]).toMatchObject({ problemCount: 1, solvedUnknown: ["leetcode"] });
    expect(byDate["2026-12-01"].platforms).toEqual({ leetcode: 4, codeforces: 2 });
    expect(result.totals).toMatchObject({ problems: 2, submissions: 10 });
  });

  it("keeps other platforms when one fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (String(url).includes("leetcode.com")) return { ok: false, status: 503, json: async () => ({}) };
      if (String(url).includes("user.info")) return json({ status: "OK", result: [{ handle: "cfUser2" }] });
      if (String(url).includes("user.rating")) return json({ status: "OK", result: [] });
      return json({ status: "OK", result: [{ creationTimeSeconds: day("2026-12-03"), verdict: "OK", problem: { contestId: 2, index: "C" } }] });
    }));

    const result = await getCombinedActivity({ leetcode: "lcDown", codeforces: "cfUser2" }, { forceRefresh: true });
    expect(result.sources.leetcode.success).toBe(false);
    expect(result.sources.codeforces.success).toBe(true);
    expect(result.calendar).toEqual([
      { date: "2026-12-03", count: 1, submissions: 1, problemCount: 1, platforms: { codeforces: 1 } },
    ]);
  });
  it("falls back to recent accepted problems when the LeetCode heatmap is private", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({
      data: {
        matchedUser: {
          username: "privateUser",
          profile: {},
          submitStatsGlobal: { acSubmissionNum: [{ difficulty: "All", count: 40, submissions: 60 }], totalSubmissionNum: [] },
          userCalendar: { submissionCalendar: "{}" },
        },
        recentAcSubmissionList: [
          { titleSlug: "two-sum", timestamp: String(day("2026-12-05")) },
          { titleSlug: "two-sum", timestamp: String(day("2026-12-04")) },
          { titleSlug: "add-two-numbers", timestamp: String(day("2026-12-05")) },
        ],
      },
    })));

    const result = await getCombinedActivity({ leetcode: "privateUser" }, { forceRefresh: true });
    expect(result.sources.leetcode.calendarSource).toBe("recent");
    expect(result.calendar).toEqual([
      { date: "2026-12-05", count: 2, submissions: 2, problemCount: 2, platforms: { leetcode: 2 } },
    ]);
  });
  it("still loads a LeetCode profile when LeetCode refuses a private calendar", async () => {
    const fetchMock = vi.fn(async (_url, init) => {
      const { query } = JSON.parse(init.body);
      if (query.includes("userCalendar")) {
        return json({
          errors: [{ message: "no permission to check the calendar.", path: ["matchedUser", "userCalendar"] }],
          data: { matchedUser: null, recentAcSubmissionList: [] },
        });
      }
      return json({
        data: {
          matchedUser: {
            username: "lockedUser",
            profile: {},
            submitStatsGlobal: { acSubmissionNum: [{ difficulty: "All", count: 79, submissions: 120 }], totalSubmissionNum: [] },
          },
          recentAcSubmissionList: [],
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await getCombinedActivity({ leetcode: "lockedUser" }, { forceRefresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.sources.leetcode).toMatchObject({ success: true, calendarSource: "hidden" });
    expect(result.calendar).toEqual([]);
  });
  it("counts LeetCode problems, not retries, on days the recent accepted list covers", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({
      data: {
        matchedUser: {
          username: "lcRetries",
          profile: {},
          submitStatsGlobal: { acSubmissionNum: [{ difficulty: "All", count: 3, submissions: 3 }], totalSubmissionNum: [] },
          // 12-01: 5 submissions; 12-02: 6 submissions (retries included).
          userCalendar: { submissionCalendar: JSON.stringify({ [day("2026-12-01")]: 5, [day("2026-12-02")]: 6 }) },
        },
        // Fewer than 20 entries, so this is the whole accepted history.
        recentAcSubmissionList: [
          { titleSlug: "b", timestamp: String(day("2026-12-02")) },
          { titleSlug: "b", timestamp: String(day("2026-12-02") + 60) },
          { titleSlug: "c", timestamp: String(day("2026-12-02") + 120) },
          { titleSlug: "a", timestamp: String(day("2026-12-01")) },
        ],
      },
    })));

    const result = await getCombinedActivity({ leetcode: "lcRetries" }, { forceRefresh: true });
    const byDate = Object.fromEntries(result.calendar.map((d) => [d.date, d]));
    expect(byDate["2026-12-01"]).toEqual({ date: "2026-12-01", count: 5, submissions: 5, problemCount: 1, platforms: { leetcode: 5 } });
    expect(byDate["2026-12-02"]).toMatchObject({ count: 6, problemCount: 2 });
  });
});
