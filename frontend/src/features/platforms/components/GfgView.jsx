import { useMemo, useState } from "react";
import { ColumnChart, Heatmap } from "./charts.jsx";
import { splitMarks } from "./splitMarks.js";
import { LanguageList } from "./LanguageList.jsx";
import "./leetcode-view.css";
import "./gfg-view.css";

const LEVELS = ["School", "Basic", "Easy", "Medium", "Hard"].map((name) => ({ key: name.toLowerCase(), name }));

const num = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString());
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;
const monthYear = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });

/* -------------------------------- Standing -------------------------------- */

/** 100 marks coloured by level: how the user's solved problems split from School to Hard. */
function Standing({ d }) {
  const counts = Object.fromEntries((d.levels || []).map((l) => [l.key, l.count]));
  const parts = splitMarks(counts, 100, LEVELS);
  const marks = parts.flatMap((p) => Array.from({ length: p.marks }, () => p.key));
  const tougher = (counts.medium || 0) + (counts.hard || 0);
  const listed = parts.reduce((sum, p) => sum + p.count, 0);

  return (
    <section className="lc-standing" aria-label="Your GeeksforGeeks progress">
      <div className="lc-standing-head">
        <p className="lc-solved">
          <span className="lc-solved-num">{num(d.problemsSolved)}</span>
          <span className="lc-solved-of">problems solved on GeeksforGeeks</span>
        </p>
        <div className="gfg-standing-side">
          <p className="lc-standing-line">
            {!listed ? (
              "Solve a problem on GeeksforGeeks to start your record."
            ) : tougher ? (
              <>
                <strong>{num(tougher)}</strong> of them {tougher === 1 ? "is" : "are"} Medium or Hard.
              </>
            ) : (
              "All of them are School, Basic or Easy so far."
            )}
          </p>
          {d.memberSince ? <p className="gfg-since">On GeeksforGeeks since {monthYear(d.memberSince)}</p> : null}
        </div>
      </div>

      {marks.length ? (
        <div className="lc-scale" role="img" aria-label={`Solved by level: ${parts.filter((p) => p.count).map((p) => `${p.count} ${p.name}`).join(", ")}`}>
          <div className="lc-ticks" aria-hidden="true">
            {marks.map((key, i) => (
              <i key={i} className={`gfg-l-${key}`} style={{ "--i": i }} />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/* ---------------------------------- Levels --------------------------------- */

function sinceLabel(ms) {
  if (!ms) return "—";
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

function LevelLedger({ d }) {
  const total = (d.levels || []).reduce((sum, l) => sum + l.count, 0);
  const year = new Date().getFullYear();
  // Five rows of zeros say nothing a new account doesn't already know.
  if (!total) return null;
  return (
    <section className="lc-ledger gfg-ledger" aria-label="Solved by level">
      <div className="lc-ledger-row lc-ledger-labels" aria-hidden="true">
        <span />
        <span>Solved</span>
        <span>Share of your solves</span>
        <span>Solved in {year}</span>
        <span>Last solved</span>
      </div>
      {LEVELS.map(({ key, name }) => {
        const level = (d.levels || []).find((l) => l.key === key) || { count: 0, thisYear: 0, lastAt: null };
        return (
          <div key={key} className={`lc-ledger-row gfg-l-${key}${level.count ? "" : " is-empty"}`}>
            <span className="lc-ledger-name">{name}</span>
            <span className="lc-ledger-solved">
              <strong>{num(level.count)}</strong>
            </span>
            <span className="lc-ledger-cell" data-label="Share of your solves">
              {total ? `${Math.round((level.count / total) * 100)}%` : "—"}
            </span>
            <span className="lc-ledger-cell" data-label={`Solved in ${year}`}>
              {num(level.thisYear)}
            </span>
            <span className="lc-ledger-cell" data-label="Last solved">
              {sinceLabel(level.lastAt)}
            </span>
          </div>
        );
      })}
    </section>
  );
}

/* -------------------------------- Readings -------------------------------- */

function Readings({ d }) {
  const items = [
    {
      value: num(d.codingScore),
      label: "coding score",
      sub: d.monthlyScore ? `+${num(d.monthlyScore)} this month` : "None this month",
    },
    d.instituteRank
      ? { value: `#${num(d.instituteRank)}`, label: "institute rank", sub: d.instituteName || "By coding score" }
      : d.instituteName
        ? { value: d.instituteName, label: "institute", sub: "No rank there yet", text: true }
        : null,
    {
      value: plural(d.potdStreak || 0, "day"),
      label: "Problem of the Day streak",
      sub: d.potdLongestStreak ? `Longest ${plural(d.potdLongestStreak, "day")}` : "Solve today's problem to begin",
    },
    {
      value: num(d.activeDays || 0),
      label: d.activeDays === 1 ? "day with a solve" : "days with a solve",
      sub: d.longestRun > 1 ? `Best run ${plural(d.longestRun, "day")}` : d.activeDays ? "No two days in a row yet" : "None yet",
    },
    d.articles ? { value: num(d.articles), label: d.articles === 1 ? "article published" : "articles published", sub: "On GeeksforGeeks" } : null,
  ].filter(Boolean);

  return (
    <dl className="lc-readings gfg-readings" style={{ "--n": items.length }}>
      {items.map((item) => (
        <div key={item.label} className="lc-reading">
          <dt>{item.label}</dt>
          <dd className={item.text ? "is-text" : undefined} title={item.text ? item.value : undefined}>
            {item.value}
          </dd>
          <dd className="lc-reading-sub gfg-reading-sub" title={item.sub}>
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
  return (
    <section className="lc-activity">
      <header className="lc-section-head">
        <h3>Solving activity</h3>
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
        calendar={year ? d.calendarsByYear[year] : d.calendar || []}
        unit="problems"
        year={year || undefined}
        emptyNote="Each problem counts on the day you last solved it."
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
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayKey(ms) === dayKey(today.getTime())) return "Today";
  if (dayKey(ms) === dayKey(yesterday.getTime())) return "Yesterday";
  const sameYear = d.getFullYear() === today.getFullYear();
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(sameYear ? { weekday: "short" } : { year: "numeric" }) });
}

function RecentProblems({ problems }) {
  const days = useMemo(() => {
    const groups = [];
    for (const p of (problems || []).filter((x) => x.at)) {
      const key = dayKey(p.at);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.items.push(p);
      else groups.push({ key, label: dayLabel(p.at), items: [p] });
    }
    return groups;
  }, [problems]);

  return (
    <section className="lc-recent">
      <header className="lc-section-head">
        <h3>Recently solved</h3>
        {problems?.length > 1 ? <span className="lc-section-aside">Your latest {plural(problems.length, "problem")}</span> : null}
      </header>
      {days.length ? (
        <ol className="lc-timeline">
          {days.map((group) => (
            <li key={group.key} className="lc-day">
              <span className="lc-day-label">{group.label}</span>
              <ul>
                {group.items.map((p) => (
                  <li key={p.id} className={`lc-problem${p.level ? ` gfg-l-${p.level.toLowerCase()}` : ""}`}>
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noreferrer" className="lc-problem-title">
                        {p.name}
                      </a>
                    ) : (
                      <span className="lc-problem-title">{p.name}</span>
                    )}
                    <span className="lc-problem-meta">
                      {p.level ? <span className="lc-problem-diff">{p.level}</span> : null}
                      {p.lang ? <span>{p.lang}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <p className="lc-empty">No solved problems yet. Problems you solve on GeeksforGeeks show up here.</p>
      )}
    </section>
  );
}

/* ---------------------------------- Pace ----------------------------------- */

function Pace({ d }) {
  const months = (d.months || []).map((m) => ({
    name: new Date(`${m.key}-01T00:00:00`).toLocaleDateString(undefined, { month: "short" }),
    count: m.count,
  }));
  const lastYear = months.reduce((sum, m) => sum + m.count, 0);

  return (
    <section className="lc-topics gfg-pace">
      <header className="lc-section-head">
        <h3>Problems solved each month</h3>
        <span className="lc-section-aside">{lastYear ? `${num(lastYear)} in the last 12 months` : "Last 12 months"}</span>
      </header>
      {lastYear ? (
        <ColumnChart items={months} />
      ) : (
        <p className="lc-empty">Nothing solved in the last 12 months.</p>
      )}
      {d.bestDay?.count > 1 ? (
        <p className="lc-langs gfg-best-day">
          Most in one day: <strong>{plural(d.bestDay.count, "problem")}</strong> on{" "}
          {new Date(`${d.bestDay.date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}
        </p>
      ) : null}
      <LanguageList languages={d.languages} />
    </section>
  );
}

/* ---------------------------------- View ---------------------------------- */

export function GfgView({ d }) {
  return (
    <div className="lc-view gfg-view">
      <Standing d={d} />
      <LevelLedger d={d} />
      <Readings d={d} />
      <ActivityByYear d={d} />
      <div className="lc-columns">
        <RecentProblems problems={d.recentProblems} />
        <Pace d={d} />
      </div>
    </div>
  );
}
