import { afterEach, describe, expect, it, vi } from "vitest";
import { cfLanguageFamily, getCodeforcesDetails, summarizeCodeforces } from "../src/services/platformDetailsService.js";

const at = (iso) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const sub = (iso, problem, verdict, participantType = "PRACTICE", lang = "C++17 (GCC 7-32)") => ({
  creationTimeSeconds: at(iso),
  contestId: problem.contestId,
  problem,
  verdict,
  programmingLanguage: lang,
  author: { participantType },
});

const A = { contestId: 100, index: "A", name: "Easy one", rating: 800, tags: ["math"] };
const C = { contestId: 100, index: "C", name: "Missed live", rating: 1600, tags: ["dp", "math"] };
const E2 = { contestId: 200, index: "E2", name: "Hard version", rating: 2400, tags: ["graphs"] };
const Z = { contestId: 200, index: "B", name: "Never solved", rating: 1200, tags: ["greedy"] };

describe("summarizeCodeforces", () => {
  const d = summarizeCodeforces(
    { handle: "cfUser", rating: 1650, maxRating: 1720, rank: "expert", maxRank: "expert" },
    [
      { contestId: 100, contestName: "Codeforces Round 1 (Div. 2)", rank: 500, oldRating: 0, newRating: 1400, ratingUpdateTimeSeconds: at("2025-01-01") },
      { contestId: 200, contestName: "Codeforces Global Round 3", rank: 8, oldRating: 1400, newRating: 1650, ratingUpdateTimeSeconds: at("2026-02-01") },
    ],
    // Newest first, as Codeforces sends them.
    [
      sub("2026-03-01", Z, "WRONG_ANSWER"),
      sub("2026-02-01", E2, "OK", "CONTESTANT", "Python 3"),
      sub("2026-02-01", E2, "TIME_LIMIT_EXCEEDED", "CONTESTANT"),
      sub("2025-01-05", C, "OK"),
      sub("2025-01-01", C, "WRONG_ANSWER", "CONTESTANT"),
      sub("2025-01-01", A, "OK", "CONTESTANT"),
    ],
  );

  it("counts solved, first-try and never-solved problems", () => {
    expect(d.solvedCount).toBe(3);
    expect(d.unsolvedCount).toBe(1);
    expect(d.firstTryCount).toBe(1);
    expect(d.hardestSolved).toMatchObject({ rating: 2400, code: "200E2" });
  });

  it("splits solves by how they happened and tracks upsolving", () => {
    expect(d.solvedHow).toEqual({ contest: 2, practice: 1, virtual: 0, unofficial: 0 });
    expect(d.upsolve).toEqual({ missed: 1, upsolved: 1 });
  });

  it("summarises the contest record", () => {
    expect(d.bestRank).toBe(8);
    expect(d.roundsGained).toBe(2);
    expect(d.avgSolvedPerContest).toBe(1);
    expect(d.maxGain).toBe(250);
    expect(d.divisions).toEqual([
      { name: "Div. 2", count: 1 },
      { name: "Global", count: 1 },
    ]);
  });

  it("groups letters, languages and yearly heatmaps", () => {
    expect(d.letters).toEqual([
      { letter: "A", count: 1 },
      { letter: "C", count: 1 },
      { letter: "E", count: 1 },
    ]);
    expect(d.languages).toEqual([
      { name: "C++", count: 2 },
      { name: "Python", count: 1 },
    ]);
    expect(d.activeYears).toEqual([2026, 2025]);
    expect(d.calendarsByYear[2025]).toEqual([
      { date: "2025-01-01", count: 2 },
      { date: "2025-01-05", count: 1 },
    ]);
  });

  it("lists recent problems newest first with their attempts in order", () => {
    expect(d.recentProblems.map((p) => p.code)).toEqual(["200B", "200E2", "100C", "100A"]);
    expect(d.recentProblems[1].attempts.map((a) => a.status)).toEqual(["Time limit", "Accepted"]);
    expect(d.recentProblems[0]).toMatchObject({ solved: false, url: "https://codeforces.com/contest/200/problem/B" });
  });

  it("groups compiler names by language", () => {
    expect(cfLanguageFamily("GNU G++17 7.3.0")).toBe("C++");
    expect(cfLanguageFamily("PyPy 3-64")).toBe("Python");
    expect(cfLanguageFamily("GNU C11")).toBe("C");
    expect(cfLanguageFamily("Java 21 64bit")).toBe("Java");
  });
});

describe("getCodeforcesDetails rating history", () => {
  afterEach(() => vi.unstubAllGlobals());

  const stub = (ratingOk) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const path = String(url);
        if (path.includes("user.info")) {
          return { status: 200, json: async () => ({ status: "OK", result: [{ handle: "rated_one", rating: 1450, maxRating: 1500, rank: "specialist", maxRank: "specialist" }] }) };
        }
        if (path.includes("user.rating")) {
          return ratingOk
            ? { status: 200, json: async () => ({ status: "OK", result: [{ contestId: 1, contestName: "Round 1", rank: 900, oldRating: 1400, newRating: 1450, ratingUpdateTimeSeconds: 1780000000 }] }) }
            : { status: 503, json: async () => { throw new Error("busy"); } };
        }
        return { status: 200, json: async () => ({ status: "OK", result: [] }) };
      }),
    );

  it("flags a rated account whose history didn't load", async () => {
    stub(false);
    const d = await getCodeforcesDetails("rated_one", { forceRefresh: true });
    expect(d.success).toBe(true);
    expect(d.rating).toBe(1450);
    expect(d.ratingHistory).toEqual([]);
    expect(d.ratingHistoryMissing).toBe(true);
  });

  it("doesn't flag it when the history loads", async () => {
    stub(true);
    const d = await getCodeforcesDetails("rated_one", { forceRefresh: true });
    expect(d.ratingHistory).toHaveLength(1);
    expect(d.ratingHistoryMissing).toBe(false);
  });
});

