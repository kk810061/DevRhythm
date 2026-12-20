import { describe, expect, it } from "vitest";
import { summarizeLeetCodeContests } from "../src/services/platformDetailsService.js";

const at = (iso) => Date.parse(iso) / 1000;
const entry = (title, iso, rating, ranking, problemsSolved, attended = true) => ({
  attended,
  rating,
  ranking,
  problemsSolved,
  totalProblems: 4,
  contest: { title, startTime: at(iso) },
});

describe("summarizeLeetCodeContests", () => {
  const ranking = {
    attendedContestsCount: 4,
    rating: 1712.4,
    globalRanking: 120345,
    totalParticipants: 896435,
    topPercentage: 13.4,
    badge: null,
  };
  const history = [
    entry("Weekly Contest 500", "2026-05-03T02:30:00Z", 1500, 0, 0, false),
    entry("Weekly Contest 501", "2026-05-10T02:30:00Z", 1560.2, 8120, 2),
    entry("Biweekly Contest 182", "2026-05-16T14:30:00Z", 1641.8, 3010, 3),
    entry("Weekly Contest 503", "2026-05-24T02:30:00Z", 1745.6, 1450, 4),
    entry("Weekly Contest 504", "2026-05-31T02:30:00Z", 1712.4, 0, 1),
  ];

  it("keeps attended contests in order and summarises the record", () => {
    const { contest, ratingHistory } = summarizeLeetCodeContests(ranking, history);
    expect(ratingHistory.map((h) => h.name)).toEqual([
      "Weekly Contest 501",
      "Biweekly Contest 182",
      "Weekly Contest 503",
      "Weekly Contest 504",
    ]);
    expect(ratingHistory[3]).toMatchObject({ date: "2026-05-31", rating: 1712, rank: null, solved: 1, total: 4 });
    expect(contest).toMatchObject({
      rating: 1712,
      attended: 4,
      globalRank: 120345,
      topPercentage: 13.4,
      peakRating: 1746,
      peakContest: "Weekly Contest 503",
      bestRank: 1450,
      latestRank: null,
      latestContest: "Weekly Contest 504",
      lastChange: -34,
      maxGain: 104,
      maxDrop: -34,
      avgSolved: 2.5,
      problemsPerContest: 4,
      fullSolves: 1,
    });
  });

  it("names the contest that set the peak, even when it is the latest", () => {
    const rising = history.slice(0, 4);
    const { contest } = summarizeLeetCodeContests({ ...ranking, rating: 1745.6, attendedContestsCount: 3 }, rising);
    expect(contest.peakRating).toBe(1746);
    expect(contest.peakContest).toBe("Weekly Contest 503");
    expect(contest.maxDrop).toBeNull();
  });

  it("leaves gains and drops empty after a single contest", () => {
    const { contest, ratingHistory } = summarizeLeetCodeContests(
      { ...ranking, rating: 1560.2, attendedContestsCount: 1 },
      history.slice(0, 2),
    );
    expect(ratingHistory).toHaveLength(1);
    expect(contest).toMatchObject({ lastChange: null, maxGain: null, maxDrop: null, bestRank: 8120 });
  });

  it("returns no contest for an account without a rating", () => {
    expect(summarizeLeetCodeContests(null, [])).toEqual({ contest: null, ratingHistory: [] });
    expect(summarizeLeetCodeContests({ ...ranking, attendedContestsCount: 0 }, history.slice(0, 1)).contest).toBeNull();
    expect(summarizeLeetCodeContests(undefined, undefined)).toEqual({ contest: null, ratingHistory: [] });
  });
});
