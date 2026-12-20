import { describe, expect, it } from "vitest";
import { isValidHandle, getGfgProfile, parseGfgPotd } from "../src/services/gfgService.js";

describe("gfgService", () => {
  describe("isValidHandle", () => {
    it("accepts valid alphanumeric GFG handles with underscores, hyphens, and dots", () => {
      expect(isValidHandle("alex_shah")).toBe(true);
      expect(isValidHandle("tourist")).toBe(true);
      expect(isValidHandle("geeks-for-geeks")).toBe(true);
      expect(isValidHandle("coder.1926")).toBe(true);
    });

    it("rejects invalid characters, empty strings, and out-of-range lengths", () => {
      expect(isValidHandle("")).toBe(false);
      expect(isValidHandle("a")).toBe(false);
      expect(isValidHandle("handle with spaces")).toBe(false);
      expect(isValidHandle("invalid!character")).toBe(false);
      expect(isValidHandle(null)).toBe(false);
      expect(isValidHandle(undefined)).toBe(false);
    });
  });

  describe("getGfgProfile input handling", () => {
    it("returns error early for invalid handles without performing network requests", async () => {
      const result = await getGfgProfile("!");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Invalid GeeksforGeeks handle");
    });
  });
});

describe("GeeksforGeeks Problem of the Day", () => {
  it("turns the API response into a daily challenge", () => {
    const potd = parseGfgPotd({
      date: "2026-12-15 00:00:00",
      problem_name: "Level of Node",
      problem_url: "https://www.geeksforgeeks.org/problems/level-of-nodes-1587115620/1",
      difficulty: "Medium",
      tags: { company_tags: [], topic_tags: ["Graph", "BFS"] },
      accuracy: 50.95,
      total_submissions: 69682,
    });
    expect(potd).toEqual({
      id: "gfg-potd-2026-12-15",
      title: "Level of Node",
      platform: "GeeksforGeeks",
      difficulty: "Medium",
      category: "Graph",
      tags: ["Graph", "BFS"],
      link: "https://www.geeksforgeeks.org/problems/level-of-nodes-1587115620/1",
      date: "2026-12-15",
      accuracy: 50.95,
      totalSubmissions: 69682,
    });
  });

  it("rejects a response without a problem", () => {
    expect(parseGfgPotd({})).toBeNull();
    expect(parseGfgPotd(null)).toBeNull();
  });
});
