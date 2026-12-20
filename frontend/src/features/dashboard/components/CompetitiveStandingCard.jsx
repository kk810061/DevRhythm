import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useState } from "react";

const CF_TIERS = [
  "newbie",
  "pupil",
  "specialist",
  "expert",
  "candidate master",
  "master",
  "international master",
  "grandmaster",
  "international grandmaster",
  "legendary grandmaster",
];

const num = (value) => (typeof value === "number" && Number.isFinite(value) ? value : Number(value) || 0);
const fmt = (value) => (value ? Number(value).toLocaleString() : "—");
const clamp01 = (value) => Math.min(1, Math.max(0, value));

/**
 * One entry per platform that has a contest rating. `strength` puts the different rating scales
 * on a rough 0–1 scale (CodeChef stars, Codeforces rank tier, LeetCode rating band) so the
 * strongest standing can be shown first.
 */
function buildStandings({ leetcode = {}, codeforces = {}, codechef = {} }) {
  const list = [];

  const lcRating = Math.round(num(leetcode.contestRating));
  if (lcRating > 0) {
    list.push({
      id: "leetcode",
      name: "LeetCode",
      rating: lcRating,
      subtitle: leetcode.contestBadge || null,
      details: [],
      strength: clamp01((lcRating - 1200) / 1800),
    });
  }

  const cfRating = num(codeforces.rating);
  if (cfRating > 0) {
    const tier = CF_TIERS.indexOf(String(codeforces.rank || "").toLowerCase());
    list.push({
      id: "codeforces",
      name: "Codeforces",
      rating: cfRating,
      // Tier names run long ("Legendary Grandmaster"), so the tier gets its own line under the name.
      subtitle: codeforces.rank ? String(codeforces.rank).replace(/\b\w/g, (c) => c.toUpperCase()) : null,
      details: [
        ["Max", codeforces.maxRating ? fmt(codeforces.maxRating) : null],
      ].filter(([, v]) => v),
      strength: tier >= 0 ? (tier + 1) / CF_TIERS.length : clamp01((cfRating - 800) / 2800),
    });
  }

  const ccRating = num(codechef.rating);
  if (ccRating > 0) {
    const stars = num(codechef.starsCount) || parseInt(String(codechef.stars || ""), 10) || 0;
    list.push({
      id: "codechef",
      name: "CodeChef",
      rating: ccRating,
      stars,
      details: [
        ["Div", codechef.division ? String(codechef.division).replace(/^div\s*/i, "") : null],
        ["Max", codechef.highestRating ? fmt(codechef.highestRating) : null],
      ].filter(([, v]) => v),
      strength: stars ? stars / 7 : clamp01((ccRating - 1000) / 2500),
    });
  }

  return list;
}

function bestIndex(standings) {
  let best = 0;
  standings.forEach((s, i) => {
    if (s.strength > standings[best].strength) best = i;
  });
  return best;
}

export function CompetitiveStandingCard({ leetcode, codeforces, codechef }) {
  const standings = buildStandings({ leetcode, codeforces, codechef });
  const signature = standings.map((s) => s.id).join(",");
  // Which platform is showing; reset to the strongest one when the set of rated platforms changes.
  const [view, setView] = useState({ signature, index: null });
  const index =
    view.signature === signature && view.index !== null && view.index < standings.length
      ? view.index
      : standings.length
        ? bestIndex(standings)
        : 0;
  const current = standings[index];
  const many = standings.length > 1;
  // Only CodeChef has stars; the card shows one star per CodeChef star (up to 7) behind the content.
  const starCount = current?.id === "codechef" ? Math.min(7, current.stars || 0) : 0;

  const step = (delta) =>
    setView({ signature, index: (index + delta + standings.length) % standings.length });

  return (
    <article
      className={`dashboard-metric-card dashboard-metric-card--highlight dashboard-standing${many ? " has-nav" : ""}`}
      aria-roledescription="carousel"
      aria-label={starCount ? `Competitive standing, ${current.stars} star CodeChef rating` : "Competitive standing"}
    >
      {starCount > 0 && (
        <div className="dashboard-standing-stars" style={{ "--stars": starCount }} aria-hidden="true">
          {Array.from({ length: starCount }, (_, i) => {
            // -1 at the left end, 0 in the middle, 1 at the right end: drives the arc's drop and tilt.
            const t = starCount > 1 ? (i - (starCount - 1) / 2) / ((starCount - 1) / 2) : 0;
            return <Star key={i} fill="currentColor" strokeWidth={0} style={{ "--t": t, "--t2": t * t }} />;
          })}
        </div>
      )}

      <div className="dashboard-metric-head">
        <span className="dashboard-metric-label">COMPETITIVE STANDING</span>
      </div>

      {/* Same round arrows as the Daily Challenge card, on the card's left and right edges. */}
      {many && (
        <>
          <button
            type="button"
            className="challenge-nav-btn is-prev"
            onClick={() => step(-1)}
            aria-label={`Previous platform (showing ${index + 1} of ${standings.length})`}
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <button type="button" className="challenge-nav-btn is-next" onClick={() => step(1)} aria-label="Next platform">
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </>
      )}

      <div className="dashboard-metric-split" aria-live="polite">
        <div className="dashboard-metric-val">
          {current ? current.rating.toLocaleString() : "—"}
        </div>
        {current ? (
          <div className="dashboard-metric-breakdown">
            <p className="dashboard-metric-breakdown-title">{current.name}</p>
            {current.subtitle && <p className="dashboard-metric-breakdown-sub">{current.subtitle}</p>}
            {current.details.length > 0 && (
            <dl>
              {current.details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            )}
          </div>
        ) : (
          <p className="dashboard-metric-empty">No contest rating yet</p>
        )}
      </div>
    </article>
  );
}
