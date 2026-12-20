import { useState } from "react";
import { GitFork, Star } from "lucide-react";
import { ColumnChart, Heatmap } from "./charts.jsx";
import { LanguageList } from "./LanguageList.jsx";
import "./leetcode-view.css";
import "./codeforces-view.css";
import "./github-view.css";

// GitHub's own colours for the languages people use most; others get a neutral dot.
const LANGUAGE_COLORS = {
  JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572a5", Java: "#b07219", "C++": "#f34b7d", C: "#555555",
  "C#": "#178600", Go: "#00add8", Rust: "#dea584", Ruby: "#701516", PHP: "#4f5d95", Kotlin: "#a97bff", Swift: "#f05138",
  Dart: "#00b4ab", HTML: "#e34c26", CSS: "#663399", SCSS: "#c6538c", Shell: "#89e051", "Jupyter Notebook": "#da5b0b",
  Vue: "#41b883", Svelte: "#ff3e00", Scala: "#c22d40", Haskell: "#5e5086", Lua: "#000080", R: "#198ce7",
};

const num = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString());
const plural = (n, word, many = `${word}s`) => `${num(n)} ${n === 1 ? word : many}`;
const longDate = (iso) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const monthYear = (iso) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });

function shortDate(iso) {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/* -------------------------------- Standing -------------------------------- */

/** Contributions in the last year, with every year since joining laid out beneath. */
function Standing({ d }) {
  const years = Object.entries(d.yearTotals || {})
    .map(([year, total]) => ({ year: Number(year), total }))
    .sort((a, b) => a.year - b.year);
  const max = Math.max(1, ...years.map((y) => y.total));
  const thisYear = new Date().getFullYear();

  return (
    <section className="lc-standing" aria-label="Your GitHub activity">
      <div className="lc-standing-head">
        <p className="lc-solved">
          <span className="lc-solved-num">{num(d.totalContributions)}</span>
          <span className="lc-solved-of">contributions in the last year</span>
        </p>
        <div className="gh-standing-side">
          <p className="lc-standing-line">
            {d.activeDays ? (
              <>
                Active on <strong>{plural(d.activeDays, "day")}</strong>
                {d.longestStreak > 1 ? (
                  <>
                    , with a best run of <strong>{plural(d.longestStreak, "day")}</strong> in a row
                  </>
                ) : null}
                .
              </>
            ) : (
              "No public contributions in the last year yet."
            )}
          </p>
          {d.createdAt ? <p className="gh-since">On GitHub since {monthYear(d.createdAt)}</p> : null}
        </div>
      </div>

      {years.length > 1 ? (
        <ol className="gh-years" aria-label="Contributions each year">
          {years.map((y) => (
            <li key={y.year} style={{ "--w": y.total / max }} className={y.total ? undefined : "is-empty"}>
              <span className="gh-year-label">{y.year === thisYear ? `${y.year} so far` : y.year}</span>
              <span className="gh-year-track" aria-hidden="true">
                <i />
              </span>
              <strong>{num(y.total)}</strong>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

/* -------------------------------- Readings -------------------------------- */

function Readings({ d }) {
  const items = [
    {
      value: plural(d.currentStreak || 0, "day"),
      label: "current streak",
      sub: d.longestStreak ? `Longest ${plural(d.longestStreak, "day")} in the past year` : "Contribute today to begin",
    },
    {
      value: num(d.ownRepos ?? d.publicRepos),
      label: d.ownRepos === 1 ? "repository of your own" : "repositories of your own",
      sub: d.forkedRepos ? `Plus ${plural(d.forkedRepos, "fork")}` : "Public, not counting forks",
    },
    {
      value: num(d.stars),
      label: d.stars === 1 ? "star earned" : "stars earned",
      sub: d.forks ? `Forked ${plural(d.forks, "time")}` : "On your own repositories",
    },
    {
      value: num(d.followers),
      label: d.followers === 1 ? "follower" : "followers",
      sub: `Following ${num(d.following)}`,
    },
  ];
  return (
    <dl className="lc-readings gh-readings">
      {items.map((item) => (
        <div key={item.label} className="lc-reading">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          <dd className="lc-reading-sub gh-reading-sub" title={item.sub}>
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
  // "Last year" is GitHub's own rolling view; each calendar year follows.
  const year = years.includes(picked) ? picked : null;
  return (
    <section className="lc-activity">
      <header className="lc-section-head">
        <h3>Contribution activity</h3>
        {years.length ? (
          <div className="lc-years" role="group" aria-label="Heatmap year">
            <button type="button" aria-pressed={year === null} onClick={() => setYear(null)}>
              Last 12 months
            </button>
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
        unit="contributions"
        year={year || undefined}
        emptyNote="Commits, pull requests, issues and reviews in public repositories count here."
      />
    </section>
  );
}

/* ------------------------------ Collaboration ------------------------------ */

function Collaboration({ d }) {
  const c = d.collaboration || {};
  const record = [
    c.commits !== null && c.commits !== undefined ? { label: "Commits", value: num(c.commits) } : null,
    c.pullRequests !== null && c.pullRequests !== undefined ? { label: "Pull requests opened", value: num(c.pullRequests) } : null,
    c.pullRequests && c.merged !== null && c.merged !== undefined ? { label: "Pull requests merged", value: num(c.merged) } : null,
    c.issues !== null && c.issues !== undefined ? { label: "Issues opened", value: num(c.issues) } : null,
    c.reviews !== null && c.reviews !== undefined ? { label: "Reviews of others' work", value: num(c.reviews) } : null,
  ].filter(Boolean);
  const outside = d.contributedTo || [];
  // A new account's row of zeros adds nothing; the section returns with the first commit.
  if (!outside.length && record.every((r) => r.value === "0")) return null;

  return (
    <section className={`lc-columns gh-collab${record.length && outside.length ? "" : " is-single"}`}>
      {record.length ? (
        <div className="gh-collab-record">
          <header className="lc-section-head">
            <h3>Across all of GitHub</h3>
            <span className="lc-section-aside">All time, public work</span>
          </header>
          <dl className="cf-record-list">
            {record.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {outside.length ? (
        <div className="gh-outside">
          <header className="lc-section-head">
            <h3>Contributed to</h3>
            <span className="lc-section-aside">Pull requests to others' repositories</span>
          </header>
          <ul>
            {outside.slice(0, 8).map((r) => (
              <li key={r.repo}>
                <a href={r.url} target="_blank" rel="noreferrer">
                  <span className="gh-owner">{r.repo.split("/")[0]}/</span>
                  {r.repo.split("/")[1]}
                </a>
                <span className="gh-outside-count">
                  {plural(r.prs, "pull request")}
                  {r.merged ? `, ${num(r.merged)} merged` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/* ------------------------------- Repositories ------------------------------- */

function Repositories({ d }) {
  const repos = d.repos || [];
  return (
    <section className="lc-recent gh-repos">
      <header className="lc-section-head">
        <h3>{d.reposArePinned ? "Pinned repositories" : "Recently updated repositories"}</h3>
        {d.publicRepos ? <span className="lc-section-aside">{plural(d.publicRepos, "public repository", "public repositories")}</span> : null}
      </header>
      {repos.length ? (
        <ul>
          {repos.map((r) => (
            <li key={r.fullName || r.name}>
              <a href={r.url} target="_blank" rel="noreferrer" className="gh-repo-name">
                {r.fullName && r.fullName.split("/")[0].toLowerCase() !== d.handle.toLowerCase() ? r.fullName : r.name}
              </a>
              {r.isFork ? <span className="gh-fork-tag">Fork</span> : null}
              {r.description ? <p>{r.description}</p> : null}
              <span className="gh-repo-meta">
                {r.language ? (
                  <span>
                    <i className="gh-dot" style={{ "--c": LANGUAGE_COLORS[r.language] || "var(--c-70706d)" }} />
                    {r.language}
                  </span>
                ) : null}
                {r.stars ? (
                  <span title={plural(r.stars, "star")}>
                    <Star size={12} aria-hidden="true" /> {num(r.stars)}
                  </span>
                ) : null}
                {r.forks ? (
                  <span title={plural(r.forks, "fork")}>
                    <GitFork size={12} aria-hidden="true" /> {num(r.forks)}
                  </span>
                ) : null}
                {r.pushedAt ? <span>Updated {shortDate(r.pushedAt)}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lc-empty">No public repositories yet. Repositories you create on GitHub show up here.</p>
      )}
    </section>
  );
}

/* ---------------------------------- Habits ---------------------------------- */

function Habits({ d }) {
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((name, i) => ({ name, count: d.weekdayTotals?.[i] || 0 }));
  const any = weekdays.some((w) => w.count);
  const achievements = d.achievements || [];
  return (
    <section className="lc-topics gh-habits">
      <header className="lc-section-head">
        <h3>Contributions by weekday</h3>
        <span className="lc-section-aside">Last 12 months</span>
      </header>
      {any ? <ColumnChart items={weekdays} /> : <p className="lc-empty">Nothing in the last 12 months.</p>}
      {d.busiestDay?.count ? (
        <p className="lc-langs gh-note">
          Busiest day: <strong>{plural(d.busiestDay.count, "contribution")}</strong> on {longDate(d.busiestDay.date)}
        </p>
      ) : null}
      {d.languages?.length ? (
        <>
          <span className="cf-subhead">Main language of each repository</span>
          <LanguageList languages={d.languages} unit="repository" label="Repositories per main language" />
        </>
      ) : null}
      {achievements.length ? (
        <>
          <span className="cf-subhead">Achievements</span>
          <ul className="gh-achievements">
            {achievements.map((a) => (
              <li key={a.slug} title={a.tier ? `${a.name}, earned ${a.tier} times` : a.name}>
                <img src={a.image} alt="" loading="lazy" draggable={false} />
                <span>
                  {a.name}
                  {a.tier ? <b>×{a.tier}</b> : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

/* ---------------------------------- View ---------------------------------- */

export function GitHubView({ d }) {
  return (
    <div className="lc-view gh-view">
      <Standing d={d} />
      <Readings d={d} />
      <ActivityByYear d={d} />
      <Collaboration d={d} />
      <div className="lc-columns">
        <Repositories d={d} />
        <Habits d={d} />
      </div>
    </div>
  );
}
