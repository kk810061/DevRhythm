import { useMemo, useState } from "react";
import { Heatmap, RatingChart } from "./charts.jsx";
import { LanguageList } from "./LanguageList.jsx";
import { CF_RANKS, nextRank, rankFor } from "./ranks.js";
import { RankLadder } from "./RankLadder.jsx";
import { NoContestRating } from "./NoContestRating.jsx";
import "./leetcode-view.css";
import "./codeforces-view.css";

const num = (v) =>
  v === null || v === undefined ? "—" : Number(v).toLocaleString();
const pct = (v) =>
  v === null || v === undefined || !Number.isFinite(v)
    ? "—"
    : `${Math.round(v)}%`;
const signed = (v) =>
  v === null || v === undefined
    ? "—"
    : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;
const ordinal = (n) => {
  if (n === null || n === undefined) return "—";
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${num(n)}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
// Codeforces writes ratings without separators: 1650, not 1,650.
const rating = (v) => (v === null || v === undefined ? "—" : String(v));
const rankVar = (rating) => {
  const band = rankFor(CF_RANKS, rating);
  return band ? `var(--cf-${band.key})` : "var(--c-70706d)";
};

/* ------------------------------- Standing -------------------------------- */

/** Current rating and where it sits on the Codeforces rank ladder. */
function Standing({ d }) {
  const rated = d.rating !== null && d.rating !== undefined;
  const band = rankFor(CF_RANKS, d.rating);
  const peakBand = rankFor(CF_RANKS, d.maxRating);
  const next = rated ? nextRank(CF_RANKS, d.rating) : null;

  let line = null;
  if (!rated) line = "Take part in a rated round to get your first rating.";
  else if (next)
    line = (
      <>
        <strong>{plural(next.needed, "point")}</strong> to {next.name}.
      </>
    );
  const showPeak = d.maxRating && d.maxRating !== d.rating;

  return (
    <section
      className="lc-standing cf-standing"
      aria-label="Your Codeforces rating"
    >
      <div className="lc-standing-head">
        <p className="cf-rating" style={{ "--r": rankVar(d.rating) }}>
          <span className="lc-solved-num">
            {rated ? rating(d.rating) : "Unrated"}
          </span>
          {rated ? <span className="cf-rating-rank">{band.name}</span> : null}
        </p>
        <div className="cf-standing-side">
          {line ? <p className="lc-standing-line">{line}</p> : null}
          {showPeak ? (
            <p className="cf-peak">
              Peak{" "}
              <strong style={{ color: rankVar(d.maxRating) }}>
                {rating(d.maxRating)}
              </strong>
              , {peakBand.name}
            </p>
          ) : null}
        </div>
      </div>

      <RankLadder
        ranks={CF_RANKS}
        rating={d.rating}
        maxRating={d.maxRating}
        describe={(r) => `${r.name}: ${r.from === 0 ? "below 1200" : `${r.from}+`}`}
      />
    </section>
  );
}

/* ----------------------------- Contest record ----------------------------- */

function ContestRecord({ d }) {
  const record = [
    { label: "Best finish", value: ordinal(d.bestRank) },
    { label: "Median finish", value: ordinal(d.medianRank) },
    {
      label: "Rounds with a rating gain",
      value: `${num(d.roundsGained ?? 0)} of ${num(d.contests)}`,
    },
    { label: "Problems per round", value: d.avgSolvedPerContest ?? "—" },
    {
      label: "Biggest gain",
      value: signed(d.maxGain),
      tone: d.maxGain > 0 ? "up" : null,
    },
    {
      label: "Worst drop",
      value: signed(d.maxDrop),
      tone: d.maxDrop < 0 ? "down" : null,
    },
  ];

  if (d.ratingHistoryMissing) {
    return (
      <NoContestRating>
        Codeforces didn't send your rating history this time, so the chart and
        contest record can't be shown. Refresh to try again.
      </NoContestRating>
    );
  }

  if (!d.contests) {
    return (
      <NoContestRating link={{ href: "https://codeforces.com/contests", text: "See upcoming Codeforces rounds" }}>
        No contest rating yet. Codeforces rates you after your first rated
        round, and your rating history and contest record show up here after
        that.
      </NoContestRating>
    );
  }

  return (
    <section className="lc-columns cf-contests">
      <div className="cf-history">
        <header className="lc-section-head">
          <h3>Rating history</h3>
          <span className="lc-section-aside">
            {plural(d.contests || 0, "rated round")}
          </span>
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
        {d.divisions?.length ? (
          <div className="cf-divisions">
            <span className="cf-subhead">Rounds by division</span>
            <ul>
              {d.divisions.map((div) => (
                <li
                  key={div.name}
                  style={{
                    "--w":
                      div.count / Math.max(...d.divisions.map((x) => x.count)),
                  }}
                >
                  <span>{div.name}</span>
                  <i aria-hidden="true" />
                  <strong>{div.count}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* -------------------------------- Readings -------------------------------- */

function Readings({ d }) {
  const hardest = d.hardestSolved;
  const items = [
    {
      value: num(d.solvedCount),
      label: "problems solved",
      sub: `of ${plural(d.triedCount || 0, "problem")} tried`,
    },
    {
      value: hardest ? rating(hardest.rating) : "—",
      label: "hardest problem solved",
      sub: hardest ? hardest.name : "Solve a rated problem to see one",
      color: hardest ? rankVar(hardest.rating) : undefined,
      href: hardest?.url,
    },
    {
      value: pct(
        d.solvedCount ? (d.firstTryCount / d.solvedCount) * 100 : null,
      ),
      label: "solved on the first try",
      sub: `${num(d.firstTryCount || 0)} problems with no failed submission`,
    },
    {
      value: num(d.unsolvedCount || 0),
      label: "tried, not solved",
      sub: "Problems with no accepted submission",
    },
  ];
  return (
    <dl className="lc-readings">
      {items.map((item) => (
        <div key={item.label} className="lc-reading">
          <dt>{item.label}</dt>
          <dd style={item.color ? { color: item.color } : undefined}>
            {item.value}
          </dd>
          <dd className="lc-reading-sub cf-reading-sub" title={item.sub}>
            {item.href ? (
              <a href={item.href} target="_blank" rel="noreferrer">
                {item.sub}
              </a>
            ) : (
              item.sub
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ----------------------------- How you solved ----------------------------- */

const SOLVE_KINDS = [
  { key: "contest", name: "In a contest" },
  { key: "practice", name: "Practice" },
  { key: "virtual", name: "Virtual contest" },
  { key: "unofficial", name: "Unofficial entry" },
];

function SolveSplit({ d }) {
  const how = d.solvedHow || {};
  const total = SOLVE_KINDS.reduce((sum, k) => sum + (how[k.key] || 0), 0);
  const { missed = 0, upsolved = 0 } = d.upsolve || {};
  const shown = SOLVE_KINDS.filter((k) => how[k.key]);

  return (
    <section className={`lc-columns cf-split${missed ? "" : " is-single"}`}>
      <div className="cf-split-main">
        <header className="lc-section-head">
          <h3>How you solved them</h3>
          <span className="lc-section-aside">
            Each problem counted where you first got it accepted
          </span>
        </header>
        {total ? (
          <>
            <div
              className="cf-split-bar"
              role="img"
              aria-label={shown
                .map((k) => `${how[k.key]} ${k.name.toLowerCase()}`)
                .join(", ")}
            >
              {shown.map((k) => (
                <i
                  key={k.key}
                  className={`cf-k-${k.key}`}
                  style={{ flexGrow: how[k.key] }}
                />
              ))}
            </div>
            <ul className="cf-split-legend">
              {shown.map((k) => (
                <li key={k.key} className={`cf-k-${k.key}`}>
                  <span>{k.name}</span>
                  <strong>{num(how[k.key] || 0)}</strong>
                  <small>{pct(((how[k.key] || 0) / total) * 100)}</small>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="lc-empty">No accepted problems yet.</p>
        )}
      </div>
      {missed ? (
        <div className="cf-upsolve">
          <header className="lc-section-head">
            <h3>Upsolving</h3>
          </header>
          <p className="cf-upsolve-figure">
            <strong>{num(upsolved)}</strong>
            <span>of {num(missed)}</span>
          </p>
          <p className="cf-upsolve-text">
            problems you attempted but didn't get during a contest, solved
            afterwards.
          </p>
          <div className="cf-upsolve-track" aria-hidden="true">
            <i style={{ width: `${(upsolved / missed) * 100}%` }} />
          </div>
        </div>
      ) : null}
    </section>
  );
}

/* ------------------------------- Difficulty ------------------------------- */

function Columns({ items, label, colorFor, labelEvery = 1, caption }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div
      className="cf-cols"
      style={{ "--n": items.length }}
      role="img"
      aria-label={caption}
    >
      {items.map((item, i) => (
        <div
          key={item.key}
          className="cf-col"
          title={`${item.key}: ${plural(item.count, "problem")}`}
        >
          <span className="cf-col-bar">
            <i
              style={{
                height: `${Math.max(2, (item.count / max) * 100)}%`,
                background: colorFor(item),
              }}
            />
          </span>
          <span className="cf-col-label">
            {i % labelEvery === 0 || i === items.length - 1 ? label(item) : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

function Difficulty({ d }) {
  const ratings = (d.ratingDistribution || []).map((r) => ({
    key: r.rating,
    count: r.count,
  }));
  const letters = (d.letters || []).map((l) => ({
    key: l.letter,
    count: l.count,
  }));
  const busiest = ratings
    .filter((r) => r.key !== "Unrated")
    .sort((a, b) => b.count - a.count)[0];
  return (
    <section className="lc-columns cf-difficulty">
      <div>
        <header className="lc-section-head">
          <h3>Solved by problem rating</h3>
          <span className="lc-section-aside">
            {busiest
              ? `Most solved at ${busiest.key}, coloured by the rank it matches`
              : "Coloured by the rank it matches"}
          </span>
        </header>
        {ratings.length ? (
          <Columns
            items={ratings}
            label={(r) => (r.key === "Unrated" ? "?" : r.key)}
            labelEvery={ratings.length > 14 ? 4 : 1}
            colorFor={(r) =>
              r.key === "Unrated" ? "var(--c-dededb)" : rankVar(Number(r.key))
            }
            caption={`Solved by rating: ${ratings.map((r) => `${r.count} at ${r.key}`).join(", ")}`}
          />
        ) : (
          <p className="lc-empty">No accepted problems yet.</p>
        )}
      </div>
      <div className="cf-letters">
        <header className="lc-section-head">
          <h3>How deep you go</h3>
          <span className="lc-section-aside">By problem letter</span>
        </header>
        {letters.length ? (
          <Columns
            items={letters}
            label={(l) => l.key}
            colorFor={(l) =>
              `color-mix(in srgb, var(--pc) ${100 - letters.indexOf(l) * 7}%, var(--c-dededb))`
            }
            caption={`Solved by letter: ${letters.map((l) => `${l.count} ${l.key}`).join(", ")}`}
          />
        ) : (
          <p className="lc-empty">No contest problems solved yet.</p>
        )}
      </div>
    </section>
  );
}

/* -------------------------------- Activity -------------------------------- */

function ActivityByYear({ d }) {
  const years = (d.activeYears || []).filter((y) => d.calendarsByYear?.[y]);
  const [picked, setYear] = useState(null);
  const year = years.includes(picked) ? picked : (years[0] ?? null);
  return (
    <section className="lc-activity">
      <header className="lc-section-head">
        <h3>Submission activity</h3>
        {years.length > 1 ? (
          <div className="lc-years" role="group" aria-label="Heatmap year">
            {years.map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={year === y}
                onClick={() => setYear(y)}
              >
                {y}
              </button>
            ))}
          </div>
        ) : null}
      </header>
      <Heatmap
        calendar={year ? d.calendarsByYear[year] : d.calendar}
        unit="submissions"
        year={year || undefined}
      />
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
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1,
  );
  if (dayKey(ms) === dayKey(today.getTime())) return "Today";
  if (dayKey(ms) === dayKey(yesterday.getTime())) return "Yesterday";
  const sameYear = d.getFullYear() === today.getFullYear();
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? { weekday: "short" } : { year: "numeric" }),
  });
}

function RecentProblems({ problems }) {
  const days = useMemo(() => {
    const groups = [];
    for (const p of problems || []) {
      if (!p.lastAt) continue;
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
        <h3>Recent problems</h3>
        <span className="lc-section-aside">Your latest 20</span>
      </header>
      {days.length ? (
        <ol className="lc-timeline">
          {days.map((group) => (
            <li key={group.key} className="lc-day">
              <span className="lc-day-label">{group.label}</span>
              <ul>
                {group.items.map((p) => {
                  const misses = p.attempts.filter(
                    (a) => a.status !== "Accepted",
                  );
                  const retries = p.solved
                    ? p.attempts.findIndex((a) => a.status === "Accepted")
                    : misses.length;
                  const Title = p.url ? "a" : "span";
                  return (
                    <li
                      key={p.id}
                      className={`lc-problem${p.solved ? "" : " is-unsolved"}`}
                      style={{ "--d": rankVar(p.rating) }}
                    >
                      <Title
                        className="lc-problem-title"
                        {...(p.url
                          ? { href: p.url, target: "_blank", rel: "noreferrer" }
                          : {})}
                      >
                        {p.name}
                      </Title>
                      <span className="lc-problem-meta">
                        <span className="cf-code">{p.code}</span>
                        {p.rating ? (
                          <span className="lc-problem-diff">
                            {rating(p.rating)}
                          </span>
                        ) : null}
                        {p.inContest ? <span>In contest</span> : null}
                        {p.tags?.length ? (
                          <span>{p.tags.slice(0, 2).join(", ")}</span>
                        ) : null}
                      </span>
                      <span
                        className="lc-attempts"
                        aria-label={p.attempts.map((a) => a.status).join(", ")}
                      >
                        {p.attempts.map((a, i) => (
                          <i
                            key={`${a.at}-${i}`}
                            className={
                              a.status === "Accepted" ? "is-ok" : "is-miss"
                            }
                            title={a.status}
                          />
                        ))}
                        <span className="lc-attempts-text">
                          {!p.solved
                            ? misses.length
                              ? `Not solved yet, last: ${misses[misses.length - 1].status.toLowerCase()}`
                              : "Not solved yet"
                            : retries > 0
                              ? `Solved after ${retries === 1 ? "1 miss" : `${retries} misses`}`
                              : "Solved first try"}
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
        <p className="lc-empty">
          No submissions yet. Problems you submit on Codeforces show up here.
        </p>
      )}
    </section>
  );
}

/* ---------------------------------- Tags ---------------------------------- */

function TagCloud({ tags, languages }) {
  const max = Math.max(1, ...(tags || []).map((t) => t.count));
  return (
    <section className="lc-topics">
      <header className="lc-section-head">
        <h3>Tags</h3>
        <span className="lc-section-aside">Bolder means more solved</span>
      </header>
      {tags?.length ? (
        <p className="lc-level-tags">
          {tags.map((t) => (
            <span
              key={t.name}
              className="lc-tag"
              style={{ "--w": t.count / max }}
            >
              {t.name}
              <sup>{num(t.count)}</sup>
            </span>
          ))}
        </p>
      ) : (
        <p className="lc-level-tags lc-level-empty">
          Tags appear once you solve a problem.
        </p>
      )}
      <LanguageList languages={languages} />
    </section>
  );
}

/* ---------------------------------- View ---------------------------------- */

export function CodeforcesView({ d }) {
  return (
    <div className="lc-view cf-view">
      <Standing d={d} />
      <ContestRecord d={d} />
      <Readings d={d} />
      <SolveSplit d={d} />
      <Difficulty d={d} />
      <ActivityByYear d={d} />
      <div className="lc-columns">
        <RecentProblems problems={d.recentProblems} />
        <TagCloud tags={d.tags} languages={d.languages} />
      </div>
    </div>
  );
}
