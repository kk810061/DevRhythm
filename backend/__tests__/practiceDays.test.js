import { describe, expect, it } from "vitest";
import { practiceDays } from "../src/utils/practiceDays.js";

describe("practiceDays", () => {
  it("knows what was solved on LeetCode only from the day its accepted list covers", () => {
    const days = practiceDays("leetcode", {
      calendarSource: "submissions",
      calendar: [{ date: "2026-12-10", count: 12 }, { date: "2026-12-18", count: 6 }, { date: "2026-12-19", count: 5 }, { date: "2026-12-20", count: 3 }],
      solvedCalendar: [{ date: "2026-12-18", count: 2 }, { date: "2026-12-19", count: 4 }],
      solvedExactFrom: "2026-12-19",
    });
    expect(days).toEqual([
      { date: "2026-12-10", submissions: 12, solved: 0, exact: false },
      { date: "2026-12-18", submissions: 6, solved: 2, exact: false },
      { date: "2026-12-19", submissions: 5, solved: 4, exact: true },
      { date: "2026-12-20", submissions: 3, solved: 0, exact: true },
    ]);
  });

  it("treats a CodeChef day as a minimum unless every submission is listed", () => {
    const attempt = (status, time) => ({ status, at: Date.parse(`${time}+05:30`) });
    const days = practiceDays("codechef", {
      calendarSource: "submissions",
      calendar: [{ date: "2026-12-20", count: 12 }, { date: "2026-12-23", count: 3 }],
      recentProblems: [
        { code: "AAA", attempts: [attempt("Wrong answer", "2026-12-23T01:00:00"), attempt("Accepted", "2026-12-23T01:10:00")] },
        { code: "BBB", attempts: [attempt("Accepted", "2026-12-23T20:00:00")] },
        { code: "CCC", attempts: [attempt("Accepted", "2026-12-20T20:00:00")] },
      ],
    });
    expect(days).toEqual([
      { date: "2026-12-20", submissions: 12, solved: 1, exact: false },
      { date: "2026-12-23", submissions: 3, solved: 2, exact: true },
    ]);
  });

  it("leaves out GitHub contributions and CodeChef contest days", () => {
    const calendar = [{ date: "2026-12-20", count: 4 }];
    expect(practiceDays("github", { calendar })).toEqual([]);
    expect(practiceDays("codechef", { calendar, calendarSource: "contests" })).toEqual([]);
  });

  it("counts every GeeksforGeeks entry as solved", () => {
    expect(practiceDays("geeksforgeeks", { calendar: [{ date: "2026-12-20", count: 4 }] }))
      .toEqual([{ date: "2026-12-20", submissions: 4, solved: 4, exact: true }]);
  });
});
