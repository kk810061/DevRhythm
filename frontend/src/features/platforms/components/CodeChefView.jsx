import { useMemo, useState } from "react";
import { Heatmap, RatingChart } from "./charts.jsx";
import { RankLadder } from "./RankLadder.jsx";
import { CC_RANKS, nextRank, rankFor } from "./ranks.js";
import "./leetcode-view.css";
import "./codeforces-view.css";
import "./codechef-view.css";

const num = (v) => (v === null || v === undefined || v === "" ? "—" : typeof v === "number" ? v.toLocaleString() : v);
const signed = (v) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`);
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;
const starVar = (rating) => rankFor(CC_RANKS, rating)?.color || "var(--c-70706d)";

/* -------------------------------- Standing -------------------------------- */

function Standing({ d }) {
  const rated = d.rating !== null && d.rating !== undefined && d.contests > 0;
  const band = rankFor(CC_RANKS, d.rating);
  const next = rated ? nextRank(CC_RANKS, d.rating) : null;
  const showPeak = rated && d.highestRating && d.highestRating !== d.rating;

  return (
    <section className="lc-standing" aria-label="Your CodeChef rating">
      <div className="lc-standing-head">
        <p className="cf-rating" style={{ "--r": starVar(d.rating) }}>
          <span className="lc-solved-num">{rated ? d.rating : "Unrated"}</span>
          {rated ? (
            <span className="cf-rating-rank">
              {band.name}
              {d.division ? <span className="cc-division">{d.division}</span> : null}
              {d.provisional ? (
                <span className="cc-provisional" title="CodeChef marks a rating provisional until it has settled over a few contests.">
                  Provisional
                </span>
              ) : null}
            </span>
          ) : null}
        </p>
        <div className="cf-standing-side">
          <p className="lc-standing-line">
            {!rated ? (
              "Take part in a rated contest to get your first rating."
            ) : next ? (
              <>
                <strong>{plural(next.needed, "point")}</strong> to {next.name}.
              </>
            ) : null}
          </p>
          {showPeak || d.league ? (
            <p className="cf-peak">
              {showPeak ? (
                <>
                  Highest <strong style={{ color: starVar(d.highestRating) }}>{d.highestRating}</strong>
                </>
              ) : null}
              {showPeak && d.league ? ", " : null}
              {d.league || null}
            </p>
          ) : null}
        </div>
      </div>
      <RankLadder
        ranks={CC_RANKS}
        rating={rated ? d.rating : null}
        maxRating={rated ? d.highestRating : null}
        describe={(r) => `${r.name}: ${r.from === 0 ? "below 1400" : `${r.from}+`}`}
      />
    </section>
  );
}

/* --------------------------------- Contests -------------------------------- */

function ContestRecord({ d }) {
  if (!d.contests || !d.ratingHistory?.length) {
    return (
      <section className="cf-no-contests">
        <header className="lc-section-head">
          <h3>Contests</h3>
        </header>
        <p className="lc-empty">No rated contests yet. Your rating history and contest record show up here after your first rated contest.</p>
      </section>
    );
  }

  // Only figures the account actually has: a single contest has no gain or drop yet.
  const record = [
    { label: "Best rank", value: num(d.bestRank) },
    { label: "Latest rank", value: num(d.latestRank) },
    d.lastChange !== null && d.lastChange !== undefined
      ? { label: "Last change", value: signed(d.lastChange), tone: d.lastChange > 0 ? "up" : d.lastChange < 0 ? "down" : null }
      : null,
    d.avgSolvedPerContest !== null && d.avgSolvedPerContest !== undefined ? { label: "Problems per contest", value: d.avgSolvedPerContest } : null,
    d.maxGain !== null && d.maxGain !== undefined ? { label: "Biggest gain", value: signed(d.maxGain), tone: "up" } : null,
    d.maxDrop !== null && d.maxDrop !== undefined ? { label: "Worst drop", value: signed(d.maxDrop), tone: "down" } : null,
  ].filter(Boolean);

  return (
    <section className="lc-columns cf-contests">
      <div className="cf-history">
        <header className="lc-section-head">
          <h3>Rating history</h3>
          <span className="lc-section-aside">{plural(d.contests, "rated contest")}</span>
        </header>
        <RatingChart points={d.ratingHistory} />
      </div>
      <div className="cf-record">
        <header className="lc-section-head">
          <h3>Contest record</h3>
        </header>
        <dl className="cf-record-list">
          {record.map((r) => (
            <div key={r.label}>
              <dt>{r.label}</dt>
              <dd className={r.tone ? `is-${r.tone}` : undefined}>{r.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* -------------------------------- Readings -------------------------------- */

function Readings({ d }) {
  const rankText = (r) => (typeof r === "number" ? `#${num(r)}` : num(r));
  const items = [
    {
      value: num(d.problemsSolved),
      label: "problems solved",
      sub: d.contests ? `${plural(d.contests, "rated contest")} entered` : "In practice so far",
    },
    {
      value: d.globalRank ? rankText(d.globalRank) : "Unranked",
      label: "global rank",
      // With a DSA rating the country rank has no card of its own, so it rides along here.
      sub: !d.globalRank
        ? "Ranks appear after your first rated contest"
        : d.dsa && d.countryRank
          ? `${rankText(d.countryRank)} in ${d.country || "your country"}`
          : "By rating",
    },
    d.dsa
      ? {
          value: d.dsa.rating ?? "—",
          label: "DSA rating",
          sub: d.dsa.contests ? `From ${plural(d.dsa.contests, "DSA contest")}` : "From DSA contests",
          color: starVar(d.dsa.rating),
        }
      : d.countryRank
        ? { value: rankText(d.countryRank), label: "country rank", sub: d.country || "By rating" }
        : null,
    d.institution ? { value: d.institution, label: "institution", sub: d.country || "From your CodeChef profile", text: true } : null,
  ].filter(Boolean);
  return (
    <dl className="lc-readings cc-readings" style={{ "--n": items.length }}>
      {items.map((item) => (
        <div key={item.label} className="lc-reading">
          <dt>{item.label}</dt>
          <dd
            className={item.text ? "is-text" : undefined}
            style={item.color ? { color: item.color } : undefined}
            title={item.text ? item.value : undefined}
          >
            {item.value}
          </dd>
          <dd className="lc-reading-sub cf-reading-sub" title={item.sub}>
            {item.sub}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* -------------------------------- Activity -------------------------------- */

function ActivityByYear({ d }) {
  const years = (d.activeYears || []).filter((y) => d.calendarsByYear?.[y]);
  const [picked, setYear] = useState(null);
  const year = years.includes(picked) ? picked : years[0] ?? null;
  const fromContests = d.calendarSource === "contests";
  return (
    <section className="lc-activity">
      <header className="lc-section-head">
        <h3>{fromContests ? "Contest activity" : "Submission activity"}</h3>
        {years.length > 1 ? (
          <div className="lc-years" role="group" aria-label="Heatmap year">
            {years.map((y) => (
              <button key={y} type="button" aria-pressed={year === y} onClick={() => setYear(y)}>
                {y}
              </button>
            ))}
          </div>
        ) : null}
      </header>
      <Heatmap
        calendar={year ? d.calendarsByYear[year] : d.calendar}
        unit={fromContests ? "contests" : "submissions"}
        year={year || undefined}
        emptyNote={fromContests ? "CodeChef didn't share daily submissions this time, so this shows contest days." : undefined}
      />
    </section>
  );
}

/* --------------------------- Learning and badges --------------------------- */

function Learning({ d }) {
  const paths = [
    ...(d.learningPaths || []).map((p) => ({ ...p, kind: "Learning path" })),
    ...(d.practicePaths || []).map((p) => ({ ...p, kind: "Practice path" })),
  ];
  const badges = d.badges || [];
  if (!paths.length && !badges.length) return null;

  return (
    <section className={`lc-columns cc-learning${paths.length && badges.length ? "" : " is-single"}`}>
      {paths.length ? (
        <div className="cc-paths">
          <header className="lc-section-head">
            <h3>Learning and practice paths</h3>
            <span className="lc-section-aside">{`${paths.filter((p) => p.progress >= 100).length} of ${paths.length} completed`}</span>
          </header>
          <ul>
            {paths.map((p) => (
              <li key={`${p.kind}-${p.name}`} style={{ "--p": `${Math.min(100, p.progress)}%` }}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.name}
                </a>
                <span className="cc-path-kind">{p.kind}</span>
                <span className="cc-path-track" aria-hidden="true">
                  <i />
                </span>
                <strong>{p.progress >= 100 ? "Done" : `${Math.round(p.progress)}%`}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {badges.length ? (
        <div className="cc-badges">
          <header className="lc-section-head">
            <h3>Badges</h3>
          </header>
          <ul>
            {badges.map((b) => (
              <li key={b.name}>
                {b.image ? <img src={b.image} alt="" loading="lazy" draggable={false} /> : null}
                <span>
                  <strong>{b.name.replace(/\s*Badge$/i, "")}</strong>
                  <small>{b.description}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/* ----------------------------- Recent problems ----------------------------- */

const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function dayLabel(ms) {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayKey(ms) === dayKey(today.getTime())) return "Today";
  if (dayKey(ms) === dayKey(yesterday.getTime())) return "Yesterday";
  const sameYear = d.getFullYear() === today.getFullYear();
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(sameYear ? { weekday: "short" } : { year: "numeric" }) });
}

function RecentProblems({ problems }) {
  const days = useMemo(() => {
    const groups = [];
    for (const p of problems || []) {
      const key = dayKey(p.lastAt);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.items.push(p);
      else groups.push({ key, label: dayLabel(p.lastAt), items: [p] });
    }
    return groups;
  }, [problems]);

  return (
    <section className="lc-recent">
      <header className="lc-section-head">
        <h3>Recent submissions</h3>
        <span className="lc-section-aside">Grouped by problem</span>
      </header>
      {days.length ? (
        <ol className="lc-timeline">
          {days.map((group) => (
            <li key={group.key} className="lc-day">
              <span className="lc-day-label">{group.label}</span>
              <ul>
                {group.items.map((p) => {
                  const retries = p.solved ? p.attempts.findIndex((a) => a.status === "Accepted") : 0;
                  const last = p.attempts[p.attempts.length - 1];
                  const langs = [...new Set(p.attempts.map((a) => a.lang).filter(Boolean))];
                  return (
                    <li key={p.id} className={`lc-problem${p.solved ? "" : " is-unsolved"}`} style={{ "--d": p.solved ? "var(--lc-easy)" : "var(--lc-hard)" }}>
                      <a className="lc-problem-title" href={p.url} target="_blank" rel="noreferrer">
                        {p.code}
                      </a>
                      <span className="lc-problem-meta">
                        {p.contest ? <span>{p.contest}</span> : <span>Practice</span>}
                        {langs.length ? <span>{langs.join(", ")}</span> : null}
                      </span>
                      <span className="lc-attempts" aria-label={p.attempts.map((a) => a.status).join(", ")}>
                        {p.attempts.map((a, i) => (
                          <i key={`${a.at}-${i}`} className={a.status === "Accepted" ? "is-ok" : "is-miss"} title={a.status} />
                        ))}
                        <span className="lc-attempts-text">
                          {!p.solved
                            ? `Not accepted here, last: ${last.status.toLowerCase()}`
                            : retries > 0
                              ? `Accepted after ${retries === 1 ? "1 miss" : `${retries} misses`}`
                              : "Accepted first try"}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <p className="lc-empty">No recent submissions. Problems you submit on CodeChef show up here.</p>
      )}
    </section>
  );
}

/* --------------------------- Problems by contest --------------------------- */

function ContestProblems({ contests }) {
  const list = [...(contests || [])].reverse();
  return (
    <section className="lc-topics cc-contest-problems">
      <header className="lc-section-head">
        <h3>Solved in contests</h3>
        <span className="lc-section-aside">Newest first</span>
      </header>
      {list.length ? (
        <ol>
          {list.map((c) => (
            <li key={c.name}>
              <span className="cc-contest-name">
                {c.name.replace(/\s*\(Rated\)\s*$/i, "")}
                <b>{c.problems.length}</b>
              </span>
              <span className="cc-contest-list">{c.problems.join(", ") || "No problems solved"}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="lc-empty">Problems you solve during contests show up here.</p>
      )}
    </section>
  );
}

/* ---------------------------------- View ---------------------------------- */

export function CodeChefView({ d }) {
  return (
    <div className="lc-view cc-view">
      <Standing d={d} />
      <ContestRecord d={d} />
      <Readings d={d} />
      <ActivityByYear d={d} />
      <Learning d={d} />
      <div className="lc-columns">
        <RecentProblems problems={d.recentProblems} />
        <ContestProblems contests={d.contestProblems} />
      </div>
    </div>
  );
}
