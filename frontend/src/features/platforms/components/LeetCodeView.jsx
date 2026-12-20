import { useMemo, useState } from "react";
import { Heatmap, RatingChart } from "./charts.jsx";
import { splitMarks } from "./splitMarks.js";
import { LanguageList } from "./LanguageList.jsx";
import { NoContestRating } from "./NoContestRating.jsx";
import "./leetcode-view.css";
import "./codeforces-view.css";

const DIFFICULTIES = [
  { key: "easy", name: "Easy" },
  { key: "medium", name: "Medium" },
  { key: "hard", name: "Hard" },
];
const LEVELS = [
  { key: "fundamental", name: "Fundamental" },
  { key: "intermediate", name: "Intermediate" },
  { key: "advanced", name: "Advanced" },
];

const num = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString());
const pct = (v, digits = 1) => (v === null || v === undefined ? "—" : `${Number(v).toFixed(digits).replace(/\.0$/, "")}%`);
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;
const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v))}`;
const has = (v) => v !== null && v !== undefined;

/* ------------------------------- Standing -------------------------------- */

/** 100 marks coloured by difficulty: how the user's solved problems split between Easy, Medium and Hard. */
function Standing({ solved, available, beats }) {
  const overall = beats.all;
  const parts = splitMarks(solved);
  const marks = parts.flatMap((p) => Array.from({ length: p.marks }, () => p.key));
  const shown = parts.filter((p) => p.marks);
  return (
    <section className="lc-standing" aria-label="Your LeetCode progress">
      <div className="lc-standing-head">
        <p className="lc-solved">
          <span className="lc-solved-num">{num(solved.all)}</span>
          <span className="lc-solved-of">problems solved of {num(available)}</span>
        </p>
        {overall != null ? (
          <p className="lc-standing-line">
            You've solved more problems than <strong>{pct(overall)}</strong> of LeetCode users.
          </p>
        ) : null}
      </div>

      {marks.length ? (
        <div
          className="lc-scale"
          role="img"
          aria-label={`Solved by difficulty: ${shown.map((p) => `${p.count} ${p.name}`).join(", ")}`}
        >
          <div className="lc-ticks" aria-hidden="true">
            {marks.map((key, i) => (
              <i key={i} className={`lc-d-${key}`} style={{ "--i": i }} />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/* ------------------------------ Difficulties ------------------------------ */

function DifficultyLedger({ d }) {
  const unsolved = d.unsolved || { all: 0 };
  return (
    <section className="lc-ledger" aria-label="Solved by difficulty">
      <div className="lc-ledger-row lc-ledger-labels" aria-hidden="true">
        <span />
        <span>Solved</span>
        <span>Share of your solves</span>
        <span>Acceptance</span>
        <span>Ahead of</span>
        <span>Tried, not solved</span>
      </div>
      {DIFFICULTIES.map(({ key, name }) => {
        const solved = d.solved[key] || 0;
        const available = d.available[key] || 0;
        const share = d.solved.all ? (solved / d.solved.all) * 100 : null;
        return (
          <div key={key} className={`lc-ledger-row lc-d-${key}`}>
            <span className="lc-ledger-name">{name}</span>
            <span className="lc-ledger-solved">
              <strong>{num(solved)}</strong>
              <small>/ {num(available)}</small>
            </span>
            <span className="lc-ledger-cell" data-label="Share of your solves">{pct(share, 0)}</span>
            <span className="lc-ledger-cell" data-label="Accepted">{pct(d.acceptanceByDifficulty?.[key])}</span>
            <span className="lc-ledger-cell" data-label="Ahead of">{pct(d.beats?.[key])} of users</span>
            <span className={`lc-ledger-cell${unsolved[key] ? " has-unsolved" : ""}`} data-label="Tried, not solved">
              {num(unsolved[key] || 0)}
            </span>
          </div>
        );
      })}
    </section>
  );
}

/* -------------------------------- Readings -------------------------------- */

function Readings({ d }) {
  const contestRating = d.contest?.rating;
  // Without a contest rating, show the hardest kind of topic the user has solved instead.
  const hardest = ["advanced", "intermediate", "fundamental"]
    .map((level) => (d.topics || []).filter((t) => t.level === level && t.solved > 0).sort((a, b) => b.solved - a.solved)[0])
    .find(Boolean);

  const items = [
    { value: pct(d.acceptanceRate), label: "of submissions accepted", sub: plural(d.totalSubmissions || 0, "submission") },
    { value: d.ranking ? `#${num(d.ranking)}` : "—", label: "global ranking", sub: "By problems solved" },
    { value: plural(d.streak || 0, "day"), label: "current streak", sub: `${plural(d.activeDays || 0, "active day")} in the past year` },
    contestRating
      ? {
          value: num(contestRating),
          label: "contest rating",
          sub: d.contest.topPercentage != null ? `Top ${pct(d.contest.topPercentage)} of contestants` : plural(d.contest.attended || 0, "contest"),
        }
      : {
          value: hardest ? hardest.name : "—",
          label: "hardest topic solved",
          sub: hardest ? `${plural(hardest.solved, "problem")} solved` : "Solve a problem to see one",
          text: true,
        },
  ];
  return (
    <dl className="lc-readings">
      {items.map((item) => (
        <div key={item.label} className="lc-reading">
          <dt>{item.label}</dt>
          <dd className={item.text ? "is-text" : ""} title={item.text ? item.value : undefined}>
            {item.value}
          </dd>
          <dd className="lc-reading-sub">{item.sub}</dd>
        </div>
      ))}
    </dl>
  );
}

/* -------------------------------- Contests -------------------------------- */

function ContestRecord({ d }) {
  const c = d.contest;
  const history = d.ratingHistory || [];

  if (!c || !history.length) {
    return (
      <NoContestRating link={{ href: "https://leetcode.com/contest/", text: "See LeetCode's upcoming contests" }}>
        No contest rating yet. LeetCode rates you after your first weekly or biweekly contest, and your rating history
        and contest record show up here after that.
      </NoContestRating>
    );
  }

  // Only figures the account actually has: one contest has no gain or drop yet.
  const record = [
    { label: "Peak rating", value: num(c.peakRating) },
    has(c.bestRank) ? { label: "Best rank", value: num(c.bestRank) } : null,
    has(c.lastChange)
      ? { label: "Last change", value: signed(c.lastChange), tone: c.lastChange > 0 ? "up" : c.lastChange < 0 ? "down" : null }
      : null,
    has(c.latestRank) ? { label: "Latest rank", value: num(c.latestRank) } : null,
    has(c.avgSolved) ? { label: "Problems solved per contest", value: `${c.avgSolved} of ${c.problemsPerContest}` } : null,
    has(c.avgSolved) ? { label: "Contests with every problem solved", value: num(c.fullSolves) } : null,
    has(c.maxGain) ? { label: "Biggest gain", value: signed(c.maxGain), tone: "up" } : null,
    has(c.maxDrop) ? { label: "Worst drop", value: signed(c.maxDrop), tone: "down" } : null,
  ].filter(Boolean);

  const standing = [
    c.globalRank ? `Ranked #${num(c.globalRank)}${c.totalParticipants ? ` of ${num(c.totalParticipants)}` : ""} worldwide` : null,
    c.badge ? `${c.badge} badge` : null,
  ].filter(Boolean);

  return (
    <section className="lc-columns cf-contests">
      <div className="cf-history">
        <header className="lc-section-head">
          <h3>Rating history</h3>
          <span className="lc-section-aside">{plural(c.attended, "contest")} attended</span>
        </header>
        <RatingChart points={history} />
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
        {standing.length ? <p className="lc-contest-standing">{standing.join(". ")}.</p> : null}
      </div>
    </section>
  );
}

/* ------------------------------- Heatmap year ------------------------------ */

function ActivityByYear({ d }) {
  // Newest year first; without yearly heatmaps (a private profile), fall back to the past 12 months.
  const years = (d.activeYears || []).filter((y) => d.calendarsByYear?.[y]);
  const [picked, setYear] = useState(null);
  const year = years.includes(picked) ? picked : years[0] ?? null;
  const calendar = year ? d.calendarsByYear[year] : d.calendar;
  const unit = d.calendarSource === "recent" ? "problems" : "submissions";
  const note =
    d.calendarSource === "recent"
      ? "Your LeetCode heatmap is private, so this shows only recent accepted problems."
      : d.calendarSource === "hidden"
        ? "Your LeetCode heatmap is private. Make it public in LeetCode's privacy settings to see it here."
        : undefined;

  return (
    <section className="lc-activity">
      <header className="lc-section-head">
        <h3>Submission activity</h3>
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
      <Heatmap calendar={calendar} unit={unit} emptyNote={year ? undefined : note} year={year || undefined} />
    </section>
  );
}

/* ------------------------------ Recent problems ---------------------------- */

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
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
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
        <h3>Recent problems</h3>
        <span className="lc-section-aside">The latest 20 LeetCode shares</span>
      </header>
      {days.length ? (
        <ol className="lc-timeline">
          {days.map((group) => (
            <li key={group.key} className="lc-day">
              <span className="lc-day-label">{group.label}</span>
              <ul>
                {group.items.map((p) => {
                  const difficulty = p.difficulty?.toLowerCase();
                  const retries = p.attempts.filter((a) => a.status !== "Accepted").length;
                  return (
                    <li key={p.slug} className={`lc-problem${difficulty ? ` lc-d-${difficulty}` : ""}${p.solved ? "" : " is-unsolved"}`}>
                      <a href={`https://leetcode.com/problems/${p.slug}/`} target="_blank" rel="noreferrer" className="lc-problem-title">
                        {p.title}
                      </a>
                      <span className="lc-problem-meta">
                        {p.difficulty ? <span className="lc-problem-diff">{p.difficulty}</span> : null}
                        {p.topics?.length ? <span>{p.topics.slice(0, 2).join(", ")}</span> : null}
                      </span>
                      <span className="lc-attempts" aria-label={p.attempts.map((a) => a.status).join(", ") || (p.solved ? "Accepted" : "")}>
                        {(p.attempts.length ? p.attempts : [{ status: "Accepted", at: p.solvedAt }]).map((a, i) => (
                          <i key={`${a.at}-${i}`} className={a.status === "Accepted" ? "is-ok" : "is-miss"} title={a.status} />
                        ))}
                        <span className="lc-attempts-text">
                          {!p.solved ? "Not solved yet" : retries ? `Solved after ${retries === 1 ? "1 miss" : `${retries} misses`}` : "Solved first try"}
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
        <p className="lc-empty">No recent submissions. Problems you submit on LeetCode show up here.</p>
      )}
    </section>
  );
}

/* --------------------------------- Topics --------------------------------- */

function TopicIndex({ topics, languages, badges }) {
  const max = Math.max(1, ...(topics || []).map((t) => t.solved));
  return (
    <section className="lc-topics">
      <header className="lc-section-head">
        <h3>Topics by level</h3>
        <span className="lc-section-aside">Bolder means more solved</span>
      </header>
      {LEVELS.map(({ key, name }) => {
        const list = (topics || []).filter((t) => t.level === key && t.solved > 0).sort((a, b) => b.solved - a.solved);
        return (
          <div key={key} className={`lc-level lc-level-${key}`}>
            <span className="lc-level-name">{name}</span>
            {list.length ? (
              <p className="lc-level-tags">
                {list.map((t) => (
                  <span key={t.name} className="lc-tag" style={{ "--w": t.solved / max }}>
                    {t.name}
                    <sup>{t.solved}</sup>
                  </span>
                ))}
              </p>
            ) : (
              <p className="lc-level-tags lc-level-empty">Nothing solved at this level yet.</p>
            )}
          </div>
        );
      })}
      <LanguageList languages={languages} />
      {badges?.length ? (
        <p className="lc-langs">
          Badges:{" "}
          {badges.map((b, i) => (
            <span key={b}>
              {i ? ", " : ""}
              <strong>{b}</strong>
            </span>
          ))}
        </p>
      ) : null}
    </section>
  );
}

/* ---------------------------------- View ---------------------------------- */

export function LeetCodeView({ d }) {
  return (
    <div className="lc-view">
      <Standing solved={d.solved} available={d.available.all} beats={d.beats || {}} />
      <DifficultyLedger d={d} />
      <Readings d={d} />
      <ContestRecord d={d} />
      <ActivityByYear d={d} />
      <div className="lc-columns">
        <RecentProblems problems={d.recentProblems} />
        <TopicIndex topics={d.topics || d.tags} languages={d.languages} badges={d.badges} />
      </div>
    </div>
  );
}
