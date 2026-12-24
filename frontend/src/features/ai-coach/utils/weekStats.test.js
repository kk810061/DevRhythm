import { describe, expect, it } from "vitest";
import { formatAge, formatWeek, weekTiles } from "./weekStats.js";

describe("AI Coach week stats", () => {
  it("compares problems with the week before", () => {
    const note = (problems, previousProblems) => weekTiles({ problems, previousProblems })[0].note;
    expect(note(9, 4)).toBe("5 more than the week before");
    expect(note(1, 4)).toBe("3 fewer than the week before");
    expect(note(4, 4)).toBe("Same as the week before");
  });

  it("says which platforms were counted, and compares only like with like", () => {
    const tiles = weekTiles({ problems: 20, previousProblems: null, submissions: 46, previousSubmissions: 42 }, "LeetCode");
    expect(tiles.map((t) => [t.label, t.value, t.note])).toEqual([
      ["Problems solved", 20, "On LeetCode"],
      ["Submissions", 46, "4 more than the week before"],
    ]);
  });

  it("shows a real zero but leaves out unknown totals", () => {
    const tiles = weekTiles({ problems: null, activeDays: 0, contributions: 0 });
    expect(tiles.map((t) => [t.label, t.value])).toEqual([["Active days", "0/7"], ["GitHub contributions", 0]]);
  });

  it("formats the week and the summary's age", () => {
    expect(formatWeek("2026-12-28", "2027-01-03")).toBe("Dec 28 – Jan 3");
    const now = Date.parse("2026-12-23T12:00:00Z");
    expect(formatAge("2026-12-23T11:59:40Z", now)).toBe("just now");
    expect(formatAge("2026-12-23T10:00:00Z", now)).toBe("2 hours ago");
    expect(formatAge("2026-12-22T11:00:00Z", now)).toBe("1 day ago");
  });
});
