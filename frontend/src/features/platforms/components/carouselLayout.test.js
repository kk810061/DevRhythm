import { describe, expect, it } from "vitest";
import {
  ACTIVE_SCALE,
  DEPTH_PER_STEP,
  PERSPECTIVE,
  layoutCarousel,
  loopOffset,
  loopSlots,
  nearestTurn,
  slotX,
  visualFactor,
} from "./carouselLayout.js";

// LeetCode, Codeforces, CodeChef, GeeksforGeeks, GitHub at their measured widths.
const widths = [118, 132, 120, 155, 100];
const logoOnly = [45, 45, 45, 45, 45];

/** Where each tab lands on screen once perspective is applied: [left, right] edges. */
function onScreen(layout, activeIndex) {
  return layout.map(({ x, compact }, i) => {
    const d = Math.abs(i - activeIndex);
    const centre = d ? (x * PERSPECTIVE) / (PERSPECTIVE + DEPTH_PER_STEP * d) : 0;
    const w = (compact ? logoOnly[i] : widths[i]) * (d ? visualFactor(d) : ACTIVE_SCALE);
    return [centre - w / 2, centre + w / 2];
  });
}

describe("layoutCarousel", () => {
  for (const rowWidth of [1740, 945, 340]) {
    for (let activeIndex = 0; activeIndex < widths.length; activeIndex += 1) {
      it(`keeps tabs apart and in the row (row ${rowWidth}px, selected ${activeIndex})`, () => {
        const layout = layoutCarousel({ widths, logoOnly, activeIndex, rowWidth });
        const boxes = onScreen(layout, activeIndex);
        expect(layout[activeIndex].x).toBe(0);
        for (let i = 1; i < boxes.length; i += 1) {
          expect(boxes[i][0]).toBeGreaterThan(boxes[i - 1][1]);
        }
        if (rowWidth >= 900) {
          expect(Math.max(...boxes.map((b) => Math.abs(b[0]) || 0), ...boxes.map((b) => Math.abs(b[1])))).toBeLessThanOrEqual(rowWidth / 2);
        }
      });
    }
  }

  it("shows every name on a wide row and drops far names on a narrow one", () => {
    expect(layoutCarousel({ widths, logoOnly, activeIndex: 0, rowWidth: 1740 }).some((t) => t.compact)).toBe(false);
    expect(layoutCarousel({ widths, logoOnly, activeIndex: 0, rowWidth: 600 }).some((t) => t.compact)).toBe(true);
  });
});

describe("looping carousel", () => {
  it("puts two platforms on each side of the selected one, wrapping round", () => {
    const offsets = (rotation) => [0, 1, 2, 3, 4].map((i) => loopOffset(i, rotation, 5));
    expect(offsets(0)).toEqual([0, 1, 2, -2, -1]);
    expect(offsets(4)).toEqual([1, 2, -2, -1, 0]);
    // A rotation that has kept turning past the end still wraps to the same place.
    expect(offsets(-1)).toEqual(offsets(4));
  });

  it("turns the short way round", () => {
    expect(nearestTurn(0, 4, 5)).toBe(-1);
    expect(nearestTurn(0, 2, 5)).toBe(2);
    expect(nearestTurn(-1, 0, 5)).toBe(0);
    expect(nearestTurn(7, 0, 5)).toBe(5);
  });

  it("sizes slots so the widest name never meets its neighbour", () => {
    const widest = 155;
    for (const rowWidth of [1740, 945]) {
      const { xs, compactFrom } = loopSlots({ widest, logoWidth: 45, n: 5, rowWidth });
      expect(xs).toHaveLength(3);
      expect(xs[0]).toBe(0);
      const width = (d) => (d >= compactFrom ? 45 : widest) * visualFactor(d);
      const screen = (d) => (xs[d] * PERSPECTIVE) / (PERSPECTIVE + DEPTH_PER_STEP * d);
      expect(screen(1) - width(1) / 2).toBeGreaterThan((widest * ACTIVE_SCALE) / 2);
      expect(screen(2) - width(2) / 2).toBeGreaterThan(screen(1) + width(1) / 2);
    }
  });

  it("moves smoothly between slots and keeps going past the last one", () => {
    const xs = [0, 100, 160];
    expect(slotX(0.5, xs)).toBe(50);
    expect(slotX(-1.5, xs)).toBe(-130);
    expect(slotX(2.5, xs)).toBe(190);
  });
});
