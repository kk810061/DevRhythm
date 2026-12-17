import { describe, expect, it } from "vitest";
import { splitMarks } from "./splitMarks.js";

const marksOf = (parts) => Object.fromEntries(parts.map((p) => [p.key, p.marks]));

describe("splitMarks", () => {
  it("splits 100 marks in proportion and always adds up to 100", () => {
    expect(marksOf(splitMarks({ easy: 43, medium: 34, hard: 2 }))).toEqual({ easy: 54, medium: 43, hard: 3 });
    expect(marksOf(splitMarks({ easy: 1, medium: 1, hard: 1 }))).toEqual({ easy: 34, medium: 33, hard: 33 });
  });

  it("gives a difficulty with any solve at least one mark", () => {
    const parts = marksOf(splitMarks({ easy: 1000, medium: 0, hard: 1 }));
    expect(parts).toEqual({ easy: 99, medium: 0, hard: 1 });
  });

  it("gives no marks when nothing is solved", () => {
    expect(marksOf(splitMarks({}))).toEqual({ easy: 0, medium: 0, hard: 0 });
  });

  it("splits marks over any list of levels", () => {
    const levels = ["school", "basic", "easy", "medium", "hard"].map((key) => ({ key, name: key }));
    const parts = splitMarks({ basic: 22, easy: 26, medium: 16, hard: 1 }, 100, levels);
    expect(parts.map((p) => p.key)).toEqual(["school", "basic", "easy", "medium", "hard"]);
    expect(parts.reduce((sum, p) => sum + p.marks, 0)).toBe(100);
    expect(marksOf(parts)).toEqual({ school: 0, basic: 34, easy: 40, medium: 25, hard: 1 });
  });
});
