import { describe, expect, it } from "vitest";
import {
  buildLeetCodeSchedule,
  compareEvents,
  getGeeksforGeeksContests,
  getAllRealContests,
} from "../src/services/contestService.js";

describe("Contest Service", () => {
  it("generates next recurring GeeksforGeeks contests properly", () => {
    const contests = getGeeksforGeeksContests();
    expect(Array.isArray(contests)).toBe(true);
    expect(contests.length).toBeGreaterThan(0);
    expect(contests[0].organizer).toBe("GeeksforGeeks");
    expect(contests[0].type).toBe("Contest");
    expect(contests[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("handles getAllRealContests gracefully and returns formatted array", async () => {
    const all = await getAllRealContests();
    expect(Array.isArray(all)).toBe(true);

    expect(all.length).toBeGreaterThan(0);
    const item = all[0];
    expect(item).toHaveProperty("id");
    expect(item).toHaveProperty("title");
    expect(item).toHaveProperty("organizer");
    expect(item).toHaveProperty("date");
    expect(item).toHaveProperty("time");
  });

  describe("LeetCode schedule", () => {
    // Thursday 17 Dec 2026, 10:00 IST
    const now = Date.parse("2026-12-17T04:30:00Z");
    const api = [
      { title: "Weekly Contest 533", titleSlug: "weekly-contest-533", startTime: 1797733800, duration: 5400 },
      { title: "Biweekly Contest 198", titleSlug: "biweekly-contest-198", startTime: 1797690600, duration: 5400 },
    ];

    it("lists every weekly and biweekly round in the next four weeks", () => {
      const events = buildLeetCodeSchedule(api, now);
      const summary = events.map((e) => `${e.date} ${e.title} ${e.time}`);
      expect(summary).toEqual([
        "2026-12-19 Biweekly Contest 198 08:00 pm IST (1.5 hrs)",
        "2026-12-20 Weekly Contest 533 08:00 am IST (1.5 hrs)",
        "2026-12-27 Weekly Contest 534 08:00 am IST (1.5 hrs)",
        "2027-01-02 Biweekly Contest 199 08:00 pm IST (1.5 hrs)",
        "2027-01-03 Weekly Contest 535 08:00 am IST (1.5 hrs)",
        "2027-01-10 Weekly Contest 536 08:00 am IST (1.5 hrs)",
      ]);
      expect(events.find((e) => e.title === "Weekly Contest 534").link).toBe(
        "https://leetcode.com/contest/weekly-contest-534",
      );
      expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    });

    it("uses the regular schedule when LeetCode's API returns nothing", () => {
      const later = Date.parse("2027-03-01T00:00:00Z");
      const events = buildLeetCodeSchedule([], later);
      const weekly = events.filter((e) => e.title.startsWith("Weekly"));
      expect(weekly[0].title).toBe("Weekly Contest 544");
      expect(weekly[0].date).toBe("2027-03-07");
      expect(weekly).toHaveLength(4);
      const biweekly = events.filter((e) => e.title.startsWith("Biweekly"));
      expect(biweekly[0].date).toBe("2027-03-13");
      expect(biweekly[0].title).toBe("Biweekly Contest 204");
    });

    it("marks a round that is running as live", () => {
      const during = 1797733800 * 1000 + 30 * 60 * 1000;
      const weekly = buildLeetCodeSchedule(api, during).find((e) => e.title === "Weekly Contest 533");
      expect(weekly.status).toBe("Live");
    });
  });

  it("puts GFG's Sunday contest at 7 PM IST", () => {
    const [first] = getGeeksforGeeksContests(Date.parse("2026-12-17T04:30:00Z"));
    expect(first.date).toBe("2026-12-20");
    expect(first.startsAt).toBe("2026-12-20T13:30:00.000Z");
  });

  it("orders events on the same day by start time, timeless ones last", () => {
    const events = [
      { date: "2026-12-20", title: "GFG", startsAt: "2026-12-20T13:30:00.000Z" },
      { date: "2026-12-20", title: "Hackathon deadline", startsAt: null },
      { date: "2026-12-19", title: "Biweekly", startsAt: "2026-12-19T14:30:00.000Z" },
      { date: "2026-12-20", title: "Weekly", startsAt: "2026-12-20T02:30:00.000Z" },
      { date: "2026-12-20", title: "SWERC", startsAt: "2026-12-20T09:05:00.000Z" },
    ];
    expect(events.sort(compareEvents).map((e) => e.title)).toEqual([
      "Biweekly", "Weekly", "SWERC", "GFG", "Hackathon deadline",
    ]);
  });
});
