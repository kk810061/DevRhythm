import { describe, expect, it } from "vitest";
import { bandFills, CC_RANKS, CF_RANKS, ladderBands, ladderPosition, nextRank, rankFor } from "./ranks.js";

describe("Codeforces rank ladder", () => {
  it("finds the band for a rating, boundaries included", () => {
    expect(rankFor(CF_RANKS, 1199).key).toBe("newbie");
    expect(rankFor(CF_RANKS, 1200).key).toBe("pupil");
    expect(rankFor(CF_RANKS, 2399).key).toBe("im");
    expect(rankFor(CF_RANKS, 3722).key).toBe("lgm");
    expect(rankFor(CF_RANKS, null)).toBeNull();
  });

  it("gives every band the same share of the ladder", () => {
    expect(ladderPosition(0, CF_RANKS)).toBe(0);
    expect(ladderPosition(1200, CF_RANKS)).toBeCloseTo(1 / CF_RANKS.length);
    expect(ladderPosition(2350, CF_RANKS)).toBeCloseTo(6.5 / CF_RANKS.length);
    expect(ladderPosition(5000, CF_RANKS)).toBe(1);
  });

  it("draws only up to two ranks above the account's best", () => {
    expect(ladderBands(CF_RANKS, 1294, 1334).map((r) => r.key)).toEqual(["newbie", "pupil", "specialist", "expert"]);
    expect(ladderBands(CF_RANKS, null, null).map((r) => r.key)).toEqual(["newbie", "pupil", "specialist"]);
    expect(ladderBands(CF_RANKS, 1500, 2450).at(-1).key).toBe("lgm");
    expect(ladderBands(CF_RANKS, 3722, 3811)).toHaveLength(CF_RANKS.length);
  });

  it("positions a rating within the drawn bands", () => {
    expect(ladderPosition(1300, ladderBands(CF_RANKS, 1294, 1334))).toBeCloseTo(1.5 / 4);
  });

  it("fills bands up to the rating", () => {
    expect(bandFills(1500, CF_RANKS).slice(0, 4)).toEqual([1, 1, 0.5, 0]);
    expect(bandFills(null, CF_RANKS).every((f) => f === 0)).toBe(true);
  });

  it("says how far the next rank is", () => {
    expect(nextRank(CF_RANKS, 1650)).toMatchObject({ key: "cm", needed: 250 });
    expect(nextRank(CF_RANKS, 3722)).toBeNull();
  });
});

describe("CodeChef star ladder", () => {
  it("maps ratings to stars", () => {
    expect(rankFor(CC_RANKS, 900).stars).toBe(1);
    expect(rankFor(CC_RANKS, 1400).stars).toBe(2);
    expect(rankFor(CC_RANKS, 2499).stars).toBe(6);
    expect(rankFor(CC_RANKS, 2800).stars).toBe(7);
  });

  it("fits the ladder and the next goal to the account", () => {
    expect(ladderBands(CC_RANKS, 1132, 1132).map((r) => r.stars)).toEqual([1, 2, 3]);
    expect(nextRank(CC_RANKS, 1132)).toMatchObject({ stars: 2, needed: 268 });
    expect(nextRank(CC_RANKS, 2600)).toBeNull();
  });
});
