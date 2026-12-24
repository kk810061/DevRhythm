import { describe, expect, it } from "vitest";
import { dayText, solvedValue, sumDays } from "./practiceText.js";

const day = (submissions, solved, solvedUnknown = []) => ({ submissions, solved, solvedUnknown });

describe("practice wording", () => {
  it("says how many were solved when every platform shows it", () => {
    expect(dayText(day(5, 2))).toBe("5 submissions · 2 solved");
    expect(dayText(day(1, 0))).toBe("1 submission · 0 solved");
    expect(dayText(day(0, 0))).toBe("No submissions");
    expect(solvedValue(day(5, 2))).toBe("2");
  });

  it("calls a partial count a minimum, and never shows an unknown one as zero", () => {
    expect(dayText(day(18, 4, ["codechef"]))).toBe("18 submissions · at least 4 solved");
    expect(dayText(day(12, 0, ["codechef"]))).toBe("12 submissions");
    expect(solvedValue(day(18, 4, ["codechef"]))).toBe("4+");
    expect(solvedValue(day(12, 0, ["codechef"]))).toBe("—");
  });

  it("adds up days and names each platform that hid something once", () => {
    expect(sumDays([day(5, 2), day(12, 0, ["codechef"]), day(6, 1, ["codechef", "leetcode"])]))
      .toEqual(day(23, 3, ["codechef", "leetcode"]));
  });
});
