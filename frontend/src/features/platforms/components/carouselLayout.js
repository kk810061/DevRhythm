// Must match the transforms in platforms-page.css (.pf-tab and .pf-tab.is-active .pf-tab-inner).
export const PERSPECTIVE = 900;
export const DEPTH_PER_STEP = 60; // px pushed back per step from the centre
export const TURN_PER_STEP = 9; // degrees turned toward the centre per step
export const SHRINK_PER_STEP = 0.03;
export const ACTIVE_SCALE = 1.3;

const MAX_GAP = 30;
const MIN_GAP = 6;
const EDGE_ROOM = 0.1; // the row fades out over its outer 9%; keep tabs inside that

/** How wide a tab looks on screen at a distance from the centre, as a share of its real width. */
export function visualFactor(distance) {
  if (distance === 0) return ACTIVE_SCALE;
  const scale = 1 - SHRINK_PER_STEP * distance;
  const turn = Math.cos((TURN_PER_STEP * distance * Math.PI) / 180);
  const depth = PERSPECTIVE / (PERSPECTIVE + DEPTH_PER_STEP * distance);
  return scale * turn * depth;
}

/**
 * Places tabs side by side out from the selected one, using how wide each looks once shrunk
 * and set back. If they don't fit, the gaps shrink, then the farthest tabs drop to logo only.
 * Returns, per tab, the translateX (before perspective) and whether it shows only its logo.
 */
export function layoutCarousel({ widths, logoOnly, activeIndex, rowWidth }) {
  const half = (rowWidth / 2) * (1 - EDGE_ROOM);
  const n = widths.length;

  const attempt = (gap, compactFrom) => {
    const width = (i) => (Math.abs(i - activeIndex) >= compactFrom ? logoOnly[i] : widths[i]);
    const seen = new Array(n);
    seen[activeIndex] = 0;
    let reach = (width(activeIndex) * ACTIVE_SCALE) / 2;
    for (const dir of [1, -1]) {
      let edge = (width(activeIndex) * ACTIVE_SCALE) / 2;
      for (let i = activeIndex + dir, d = 1; i >= 0 && i < n; i += dir, d += 1) {
        const w = width(i) * visualFactor(d);
        seen[i] = dir * (edge + gap + w / 2);
        edge += gap + w;
      }
      reach = Math.max(reach, edge);
    }
    return { seen, reach, width };
  };

  let result = null;
  let compactFrom = Infinity;
  for (const from of [Infinity, 3, 2, 1]) {
    for (let gap = MAX_GAP; gap >= MIN_GAP; gap -= 4) {
      const tried = attempt(gap, from);
      result = tried;
      compactFrom = from;
      if (tried.reach <= half) break;
    }
    if (result.reach <= half) break;
  }

  return result.seen.map((x, i) => {
    const d = Math.abs(i - activeIndex);
    // translateZ pulls a set-back tab toward the centre on screen; undo that so it lands at x.
    const before = d ? (x * (PERSPECTIVE + DEPTH_PER_STEP * d)) / PERSPECTIVE : 0;
    return { x: Math.round(before * 10) / 10, compact: d >= compactFrom };
  });
}

/* ------------------------------ Looping carousel ------------------------------ */

/**
 * Where tab i sits relative to the centre when the carousel has turned to `rotation` (a
 * fractional tab index). Wraps round, so with five tabs it runs from -2.5 to 2.5: two on each
 * side, and ±2.5 is directly behind, where a tab crosses from one end to the other unseen.
 */
export function loopOffset(i, rotation, n) {
  let o = (((i - rotation) % n) + n) % n;
  if (o > n / 2) o -= n;
  return o;
}

/** The rotation to animate to so the carousel turns the short way round to `index`. */
export function nearestTurn(rotation, index, n) {
  return rotation + loopOffset(index, rotation, n);
}

/**
 * Fixed slots for a looping carousel, sized for the widest tab so no pair of names can ever
 * overlap, whichever platforms end up side by side. Returns the x for each slot from the
 * centre (index 0 is the centre, 1 the first slot out) and the first slot that shows logos only.
 */
export function loopSlots({ widest, logoWidth, n, rowWidth }) {
  const side = Math.floor((n - 1) / 2);
  const count = side * 2 + 1;
  const placed = layoutCarousel({
    widths: new Array(count).fill(widest),
    logoOnly: new Array(count).fill(logoWidth),
    activeIndex: side,
    rowWidth,
  });
  const xs = placed.slice(side).map((p) => p.x);
  const compactSlot = placed.slice(side).findIndex((p) => p.compact);
  return { xs, compactFrom: compactSlot === -1 ? Infinity : compactSlot };
}

/** x for a fractional offset, between the fixed slots; past the last slot it keeps going out. */
export function slotX(offset, xs) {
  const d = Math.abs(offset);
  const last = xs.length - 1;
  let x;
  if (d >= last) {
    const step = last ? xs[last] - xs[last - 1] : 0;
    x = xs[last] + (d - last) * step;
  } else {
    const lo = Math.floor(d);
    x = xs[lo] + (xs[lo + 1] - xs[lo]) * (d - lo);
  }
  return Math.sign(offset) * x;
}
