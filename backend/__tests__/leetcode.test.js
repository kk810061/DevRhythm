import { afterEach, describe, expect, it, vi } from "vitest";
import { isValidHandle, getLeetCodeProfile, getLeetCodeDailyChallenge } from "../src/services/leetcodeService.js";

describe("leetcodeService", () => {
  describe("isValidHandle", () => {
    it("accepts valid alphanumeric LeetCode handles with underscores, hyphens, and dots", () => {
      expect(isValidHandle("alex_shah")).toBe(true);
      expect(isValidHandle("tourist")).toBe(true);
      expect(isValidHandle("mohit")).toBe(true);
      expect(isValidHandle("coder-1926")).toBe(true);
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

  describe("getLeetCodeProfile input handling", () => {
    it("returns error early for invalid handles without performing network requests", async () => {
      const result = await getLeetCodeProfile("!");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Invalid LeetCode handle");
    });
  });

  describe("getLeetCodeDailyChallenge", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("reports an error instead of a made-up challenge when LeetCode is unreachable", async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
      const result = await getLeetCodeDailyChallenge();
      expect(result.success).toBe(false);
      expect(result.data).toBeUndefined();
      expect(result.error).toContain("network down");
    });

    it("maps LeetCode's response into a challenge with title, platform, and link", async () => {
      const today = new Date().toISOString().slice(0, 10);
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        json: async () => ({
          data: {
            activeDailyCodingChallengeQuestion: {
              date: today,
              link: "/problems/two-sum/",
              question: { title: "Two Sum", titleSlug: "two-sum", difficulty: "Easy", questionFrontendId: "1", topicTags: [{ name: "Array" }] },
            },
          },
        }),
      }));
      const result = await getLeetCodeDailyChallenge();
      expect(result.success).toBe(true);
      expect(result.data.platform).toBe("LeetCode");
      expect(result.data.title).toBe("Two Sum");
      expect(result.data.link).toBe("https://leetcode.com/problems/two-sum/");
    });
  });
});
