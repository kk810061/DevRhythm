import { describe, it, expect } from "vitest";
import {
  normalizeDateKey,
  formatMonthYear,
  generateMonthGrid,
  formatSelectedDateHeading,
  getEventCategoryMeta,
  timeOfDayMinutes,
  formatChipTime,
  compareByTimeOfDay,
} from "./calendarUtils.js";

describe("calendarUtils", () => {
  it("normalizes date keys properly without UTC shifts", () => {
    expect(normalizeDateKey("2026-11-17")).toBe("2026-11-17");
    expect(normalizeDateKey("2026-11-17T14:30:00Z")).toBe("2026-11-17");
    const d = new Date(2026, 10, 15);
    expect(normalizeDateKey(d)).toBe("2026-11-15");
  });

  it("formats month and year heading", () => {
    expect(formatMonthYear(2026, 10)).toBe("NOVEMBER 2026");
    expect(formatMonthYear(2026, 8)).toBe("SEPTEMBER 2026");
  });

  it("generates a 7-column calendar grid with adjacent month days", () => {
    const grid = generateMonthGrid(2026, 10);

    expect(grid.length % 7).toBe(0);
    const nov1 = grid.find((c) => c.dateKey === "2026-11-01");
    expect(nov1).toBeDefined();
    expect(nov1.isCurrentMonth).toBe(true);
    expect(nov1.dayNumber).toBe(1);
  });

  it("formats selected date heading", () => {
    expect(formatSelectedDateHeading("2026-11-17")).toBe("TUESDAY, NOVEMBER 17");
  });

  it("maps event categories to design accents", () => {
    expect(getEventCategoryMeta("Contest").dotColor).toBe("#38bdf8");
    expect(getEventCategoryMeta("Hackathon").dotColor).toBe("#c084fc");
    expect(getEventCategoryMeta("Deadline").dotColor).toBe("#fbbf24");
    expect(getEventCategoryMeta("Unknown").dotColor).toBe("#818cf8");
  });

  it("reads clock times from event time text", () => {
    expect(timeOfDayMinutes("08:00 am IST (1.5 hrs)")).toBe(480);
    expect(timeOfDayMinutes("08:00 pm IST (1.5 hrs)")).toBe(1200);
    expect(timeOfDayMinutes("07:00 PM IST (1.5 hrs)")).toBe(1140);
    expect(timeOfDayMinutes("12:30 am IST")).toBe(30);
    expect(timeOfDayMinutes("20:00 IST (2 hrs)")).toBe(1200);
    expect(timeOfDayMinutes("5 days left (Deadline)")).toBeNull();
    expect(timeOfDayMinutes("All Day")).toBeNull();
    expect(timeOfDayMinutes(undefined)).toBeNull();
  });

  it("labels cell times with AM or PM", () => {
    expect(formatChipTime("08:00 am IST (1.5 hrs)")).toBe("8:00 AM");
    expect(formatChipTime("07:00 pm IST (1.5 hrs)")).toBe("7:00 PM");
    expect(formatChipTime("12:00 pm IST")).toBe("12:00 PM");
    expect(formatChipTime("20:05")).toBe("8:05 PM");
    expect(formatChipTime("5 days left (Deadline)")).toBeNull();
  });

  it("orders a day's events by start time, timeless ones last", () => {
    const events = [
      { title: "GFG", time: "07:00 pm IST (1.5 hrs)" },
      { title: "Deadline", time: "4 days left (Deadline)" },
      { title: "Weekly", time: "08:00 am IST (1.5 hrs)" },
      { title: "SWERC", time: "02:35 pm IST (5 hrs)" },
    ];
    expect(events.sort(compareByTimeOfDay).map((e) => e.title)).toEqual([
      "Weekly", "SWERC", "GFG", "Deadline",
    ]);
  });
});
