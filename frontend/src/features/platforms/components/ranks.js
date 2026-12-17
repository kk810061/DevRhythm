// Rank bands per platform, lowest first. `to` of the top band is a ceiling for drawing only.
export const CF_RANKS = [
  { key: "newbie", name: "Newbie", short: "N", from: 0, to: 1200 },
  { key: "pupil", name: "Pupil", short: "P", from: 1200, to: 1400 },
  { key: "specialist", name: "Specialist", short: "S", from: 1400, to: 1600 },
  { key: "expert", name: "Expert", short: "E", from: 1600, to: 1900 },
  { key: "cm", name: "Candidate Master", short: "CM", from: 1900, to: 2100 },
  { key: "master", name: "Master", short: "M", from: 2100, to: 2300 },
  { key: "im", name: "International Master", short: "IM", from: 2300, to: 2400 },
  { key: "gm", name: "Grandmaster", short: "GM", from: 2400, to: 2600 },
  { key: "igm", name: "International Grandmaster", short: "IGM", from: 2600, to: 3000 },
  { key: "lgm", name: "Legendary Grandmaster", short: "LGM", from: 3000, to: 4000 },
].map((r) => ({ ...r, color: `var(--cf-${r.key})` }));

// CodeChef stars. 1★ starts at 0 because new and low ratings can sit well below 1000.
export const CC_RANKS = [
  { stars: 1, from: 0, to: 1400 },
  { stars: 2, from: 1400, to: 1600 },
  { stars: 3, from: 1600, to: 1800 },
  { stars: 4, from: 1800, to: 2000 },
  { stars: 5, from: 2000, to: 2200 },
  { stars: 6, from: 2200, to: 2500 },
  { stars: 7, from: 2500, to: 3000 },
].map((r) => ({ ...r, key: `s${r.stars}`, name: `${r.stars}★`, short: `${r.stars}★`, color: `var(--cc-s${r.stars})` }));

const LOOK_AHEAD = 2;

/** The band a rating falls in. */
export function rankFor(ranks, rating) {
  if (rating === null || rating === undefined) return null;
  return [...ranks].reverse().find((r) => rating >= r.from) || ranks[0];
}

/**
 * The part of the ladder worth drawing for an account: the lowest band up to two
 * above the higher of its current and peak rating, so the next goals show without
 * a row of distant empty bands.
 */
export function ladderBands(ranks, rating, maxRating) {
  const top = Math.max(rating ?? 0, maxRating ?? 0);
  const last = ranks.indexOf(rankFor(ranks, top)) + LOOK_AHEAD;
  return ranks.slice(0, Math.min(ranks.length, last + 1));
}

/**
 * Where a rating sits on the drawn bands, 0 to 1. Every band gets the same width,
 * so narrow bands stay as readable as wide ones.
 */
export function ladderPosition(rating, bands) {
  const band = rankFor(bands, rating);
  if (!band) return 0;
  const i = bands.indexOf(band);
  const within = Math.min(1, Math.max(0, (rating - band.from) / (band.to - band.from)));
  return (i + within) / bands.length;
}

/** How much of each band a rating has filled, 0 to 1 per band. */
export function bandFills(rating, bands) {
  if (rating === null || rating === undefined) return bands.map(() => 0);
  return bands.map((r) => Math.min(1, Math.max(0, (rating - r.from) / (r.to - r.from))));
}

/** The next band up and the points still needed, or null at the top. */
export function nextRank(ranks, rating) {
  const band = rankFor(ranks, rating ?? 0);
  const next = ranks[ranks.indexOf(band) + 1];
  return next ? { ...next, needed: next.from - (rating ?? 0) } : null;
}
