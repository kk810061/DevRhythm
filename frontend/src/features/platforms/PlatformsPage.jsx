import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, RotateCw, Star, GitFork, Link2 } from "lucide-react";
import { useAppContext } from "../../shared/context/AppContext.jsx";
import { useTheme } from "../../shared/theme/theme.js";
import { fetchPlatformDetails, getCachedPlatformDetails } from "../../shared/services/platformDetailsService.js";
import { BarList, ColumnChart, Heatmap, RatingChart } from "./components/charts.jsx";
import { PLATFORMS, PLATFORM_IDS, platformLogo, readHandles } from "./platformMeta.js";
import { LeetCodeView } from "./components/LeetCodeView.jsx";
import { PlatformCarousel } from "./components/PlatformCarousel.jsx";
import "./platforms-page.css";


const fmt = (v, fallback = "—") => (v === null || v === undefined || v === "" ? fallback : typeof v === "number" ? v.toLocaleString() : v);
const signed = (v) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v}`);
const titleCase = (s) => (s ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : "—");

const CF_RANK_COLORS = {
  newbie: "#808080", pupil: "#008000", specialist: "#03a89e", expert: "#0000ff",
  "candidate master": "#aa00aa", master: "#ff8c00", "international master": "#ff8c00", tourist: "#ff0000",
  grandmaster: "#ff0000", "international grandmaster": "#ff0000", "legendary grandmaster": "#ff0000",
};

function StatTile({ label, value, sub, accent }) {
  return (
    <div className="pf-stat">
      <span className="pf-stat-label">{label}</span>
      <strong className="pf-stat-value" style={accent ? { color: accent } : undefined}>{value}</strong>
      {sub ? <span className="pf-stat-sub">{sub}</span> : null}
    </div>
  );
}

function Panel({ title, kicker, children, wide = false }) {
  return (
    <section className={`pf-panel${wide ? " pf-panel--wide" : ""}`}>
      <header className="pf-panel-head">
        {kicker ? <span className="pf-kicker">{kicker}</span> : null}
        <h3>{title}</h3>
      </header>
      {children}
    </section>
  );
}

/* ------------------------------ Platform views ------------------------------ */

function CodeforcesView({ d }) {
  const rankColor = CF_RANK_COLORS[d.rank?.toLowerCase()];
  const maxRankColor = CF_RANK_COLORS[d.maxRank?.toLowerCase()];
  return (
    <>
      <div className="pf-stats">
        <StatTile label="Rating" value={fmt(d.rating)} sub={titleCase(d.rank)} accent={rankColor} />
        <StatTile label="Max rating" value={fmt(d.maxRating)} sub={titleCase(d.maxRank)} accent={maxRankColor} />
        <StatTile label="Problems solved" value={fmt(d.solvedCount)} sub={`${fmt(d.totalSubmissions)} submissions`} />
        <StatTile label="Accepted" value={d.acceptanceRate != null ? `${d.acceptanceRate}%` : "—"} sub="of all submissions" />
        <StatTile label="Rated contests" value={fmt(d.contests)} sub={d.bestRank ? `Best rank ${fmt(d.bestRank)}` : null} />
        <StatTile label="Biggest rating gain" value={signed(d.maxGain)} sub={`Worst drop ${signed(d.maxDrop)}`} />
        <StatTile label="Contribution" value={signed(d.contribution)} sub="Community score" />
        <StatTile label="Friend of" value={fmt(d.friendOfCount)} sub={d.registeredAt ? `Joined ${d.registeredAt.slice(0, 4)}` : null} />
      </div>
      <Panel title="Submission activity" kicker="Heatmap" wide>
        <Heatmap calendar={d.calendar} unit="submissions" />
      </Panel>
      <div className="pf-panels">
        <Panel title="Rating history" kicker={`${d.contests} rated contests`} wide>
          <RatingChart points={d.ratingHistory} />
        </Panel>
        <Panel title="Solved by problem rating" kicker="Difficulty spread" wide>
          <ColumnChart items={d.ratingDistribution} labelKey="rating" />
        </Panel>
        <Panel title="Verdicts" kicker="All submissions">
          <BarList items={d.verdicts} />
        </Panel>
        <Panel title="Top tags" kicker="Solved problems">
          <BarList items={d.tags} limit={10} />
        </Panel>
        <Panel title="Languages" kicker="Solved problems" wide>
          <BarList items={d.languages} />
        </Panel>
      </div>
    </>
  );
}

function CodeChefView({ d }) {
  const recent = [...d.ratingHistory].reverse().slice(0, 8);
  const fromContests = d.calendarSource === "contests";
  return (
    <>
      <div className="pf-stats">
        <StatTile label="Rating" value={fmt(d.rating)} sub={d.stars ? `${"★".repeat(d.stars)} ${d.stars} star` : "Unrated"} />
        <StatTile label="Highest rating" value={fmt(d.highestRating)} sub={d.division || null} />
        <StatTile label="Global rank" value={fmt(d.globalRank)} />
        <StatTile label="Country rank" value={fmt(d.countryRank)} sub={d.country || null} />
        <StatTile label="Problems solved" value={fmt(d.problemsSolved)} />
        <StatTile label="Contests" value={fmt(d.contests)} sub={d.bestRank ? `Best rank ${fmt(d.bestRank)}` : null} />
        <StatTile label="Biggest rating gain" value={signed(d.maxGain)} sub={`Worst drop ${signed(d.maxDrop)}`} />
        <StatTile label="Institution" value={<span className="pf-stat-text">{d.institution || "—"}</span>} />
      </div>
      <Panel title={fromContests ? "Contest activity" : "Submission activity"} kicker="Heatmap" wide>
        <Heatmap
          calendar={d.calendar}
          unit={fromContests ? "contests" : "submissions"}
          emptyNote={fromContests ? "CodeChef only shares daily submissions with signed-in visitors, so this shows contest days." : undefined}
        />
      </Panel>
      <div className="pf-panels">
        <Panel title="Rating history" kicker={`${d.ratingHistory.length} rated contests`} wide>
          <RatingChart points={d.ratingHistory} />
        </Panel>
        <Panel title="Recent contests" kicker="Rank and rating" wide>
          {recent.length ? (
            <table className="pf-table">
              <thead><tr><th>Contest</th><th>Date</th><th>Rank</th><th>Rating</th></tr></thead>
              <tbody>
                {recent.map((c) => (
                  <tr key={`${c.code}-${c.date}`}>
                    <td>{c.name}</td>
                    <td>{c.date}</td>
                    <td>{fmt(c.rank)}</td>
                    <td>{c.rating}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="pf-empty-note">No rated contests yet.</p>}
        </Panel>
      </div>
    </>
  );
}

function GfgView({ d }) {
  const levelColors = { School: "#94a3b8", Basic: "#38bdf8", Easy: "#10b981", Medium: "#f59e0b", Hard: "#ef4444" };
  return (
    <>
      <div className="pf-stats">
        <StatTile label="Coding score" value={fmt(d.codingScore)} />
        <StatTile label="Problems solved" value={fmt(d.problemsSolved)} />
        <StatTile label="Monthly score" value={fmt(d.monthlyScore)} />
        <StatTile label="Institute rank" value={fmt(d.instituteRank)} sub={d.instituteName || null} />
        <StatTile label="Hard problems" value={fmt(d.levels.find((l) => l.name === "Hard")?.count)} sub={`${fmt(d.levels.find((l) => l.name === "Medium")?.count)} medium`} />
        <StatTile label="Active solving days" value={fmt(d.activeDays)} sub="Days with a solved problem" />
      </div>
      <Panel title="Problems solved" kicker="Heatmap" wide>
        <Heatmap calendar={d.calendar} unit="problems" emptyNote="Each problem counts on the day of your latest accepted submission." />
      </Panel>
      <div className="pf-panels">
        <Panel title="Solved by difficulty" kicker="School to Hard">
          <BarList items={d.levels.map((l) => ({ ...l, color: levelColors[l.name] }))} limit={5} />
        </Panel>
        <Panel title="Recently solved" kicker="Latest accepted">
          {d.recentProblems.length ? (
            <ul className="pf-list">
              {d.recentProblems.map((p) => (
                <li key={`${p.title}-${p.date}`}>
                  <span>{p.title}</span>
                  <span className="pf-list-meta">{p.level} · {p.date}</span>
                </li>
              ))}
            </ul>
          ) : <p className="pf-empty-note">No solved problems found.</p>}
        </Panel>
      </div>
    </>
  );
}

function GitHubView({ d }) {
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((name, i) => ({ name, count: d.weekdayTotals[i] || 0 }));
  const activity = [
    { name: "Commits pushed", count: d.recentActivity.commits },
    { name: "Pull requests opened", count: d.recentActivity.pullRequests },
    { name: "Issues opened", count: d.recentActivity.issues },
    { name: "Reviews", count: d.recentActivity.reviews },
    { name: "Repositories created", count: d.recentActivity.reposCreated },
  ];
  return (
    <>
      <div className="pf-stats">
        <StatTile label="Contributions" value={fmt(d.totalContributions)} sub="Last 12 months" />
        <StatTile label="Current streak" value={`${fmt(d.currentStreak)}d`} sub={`Longest ${fmt(d.longestStreak)}d`} />
        <StatTile label="Busiest day" value={fmt(d.busiestDay?.count)} sub={d.busiestDay?.date || null} />
        <StatTile label="Public repositories" value={fmt(d.publicRepos)} sub={`${fmt(d.publicGists)} gists`} />
        <StatTile label="Stars earned" value={fmt(d.stars)} sub={`${fmt(d.forks)} forks`} />
        <StatTile label="Followers" value={fmt(d.followers)} sub={`Following ${fmt(d.following)}`} />
        <StatTile label="Active days" value={fmt(d.activeDays)} sub="Days with a contribution" />
        <StatTile label="On GitHub since" value={d.createdAt ? d.createdAt.slice(0, 4) : "—"} sub={d.location || d.company || null} />
      </div>
      <Panel title="Contribution activity" kicker="Heatmap" wide>
        <Heatmap calendar={d.calendar} unit="contributions" />
      </Panel>
      <div className="pf-panels">
        <Panel title="Top repositories" kicker="By stars" wide>
          {d.topRepos.length ? (
            <div className="pf-repos">
              {d.topRepos.map((r) => (
                <a key={r.name} className="pf-repo" href={r.url} target="_blank" rel="noreferrer">
                  <strong>{r.name}</strong>
                  <p>{r.description || "No description"}</p>
                  <span className="pf-repo-meta">
                    {r.language ? <span>{r.language}</span> : null}
                    <span><Star size={11} /> {fmt(r.stars)}</span>
                    <span><GitFork size={11} /> {fmt(r.forks)}</span>
                  </span>
                </a>
              ))}
            </div>
          ) : <p className="pf-empty-note">No public repositories yet.</p>}
        </Panel>
        <Panel title="Languages" kicker="Primary language per repository">
          <BarList items={d.languages} />
        </Panel>
        <Panel title="Weekly rhythm" kicker="Contributions by weekday">
          <ColumnChart items={weekdays} />
        </Panel>
        <Panel title="Recent public activity" kicker="Latest 100 public events" wide>
          <BarList items={activity} limit={5} />
        </Panel>
      </div>
    </>
  );
}

const VIEWS = {
  leetcode: LeetCodeView,
  codeforces: CodeforcesView,
  codechef: CodeChefView,
  geeksforgeeks: GfgView,
  github: GitHubView,
};

/* ---------------------------------- Page ---------------------------------- */

export function PlatformsPage() {
  const { profile, setActivePage } = useAppContext();
  const { isDark } = useTheme();

  const handles = readHandles(profile);

  // A link can open a specific tab with /platforms?tab=<id>; otherwise start on the first connected platform.
  const [activeId, setActiveIdState] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    if (PLATFORM_IDS.includes(fromUrl)) return fromUrl;
    return PLATFORMS.find((p) => handles[p.id])?.id || PLATFORMS[0].id;
  });
  const setActiveId = (id) => {
    setActiveIdState(id);
    window.history.replaceState(window.history.state, "", `/platforms?tab=${id}`);
  };
  const platform = PLATFORMS.find((p) => p.id === activeId);
  const handle = handles[activeId];

  const key = `${activeId}:${handle.toLowerCase()}`;
  const [results, setResults] = useState({});
  const requested = useRef(new Set());
  const entry = results[key] || {};
  const data = entry.data || getCachedPlatformDetails(activeId, handle);
  const error = entry.error || "";
  // No data and no error yet means the first request for this tab is in flight.
  const loading = Boolean(handle) && (entry.loading || (!data && !error));

  const runFetch = useCallback((platformId, platformHandle, force) => {
    const resultKey = `${platformId}:${platformHandle.toLowerCase()}`;
    fetchPlatformDetails(platformId, platformHandle, { force }).then((result) => {
      setResults((prev) => ({
        ...prev,
        [resultKey]: result.success
          ? { data: result.data, error: "", loading: false }
          : { data: prev[resultKey]?.data, error: result.error, loading: false },
      }));
    });
  }, []);

  useEffect(() => {
    if (!handle || requested.current.has(key) || getCachedPlatformDetails(activeId, handle)) return;
    requested.current.add(key);
    runFetch(activeId, handle, false);
  }, [activeId, handle, key, runFetch]);

  const refresh = () => {
    if (!handle) return;
    setResults((prev) => ({ ...prev, [key]: { data, error: "", loading: true } }));
    runFetch(activeId, handle, true);
  };

  const color = isDark ? platform.darkColor : platform.color;
  const logoFor = (p) => platformLogo(p, isDark);
  const View = VIEWS[activeId];

  return (
    <main className="page-content platforms-page" style={{ "--pc": color }}>
      <h1 className="visually-hidden">Platform Stats</h1>
      <PlatformCarousel
        platforms={PLATFORMS}
        activeId={activeId}
        onSelect={setActiveId}
        isDark={isDark}
        logoFor={logoFor}
        connected={handles}
      />

      <div className="pf-body" role="tabpanel" aria-label={`${platform.name} statistics`}>
        {!handle ? (
          <div className="pf-empty">
            <img src={logoFor(platform)} alt="" />
            <h2>Connect your {platform.name} handle</h2>
            <p>Add your {platform.name} username on your Profile page to see its stats here.</p>
            <button type="button" className="pf-btn" onClick={() => setActivePage("profile")}>
              <Link2 size={13} /> Go to Profile
            </button>
          </div>
        ) : (
          <>
            <div className="pf-identity">
              <div className="pf-identity-main">
                {data?.avatar ? <img className="pf-avatar" src={data.avatar} alt="" /> : <img className="pf-avatar pf-avatar--logo" src={logoFor(platform)} alt="" />}
                <div>
                  <h2>{data?.name || handle}</h2>
                  <span className="pf-handle">@{data?.handle || handle}{data?.bio ? ` · ${data.bio}` : ""}</span>
                </div>
              </div>
              <div className="pf-identity-actions">
                {data?.syncedAt ? <span className="pf-synced">Updated {new Date(data.syncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span> : null}
                <button type="button" className="pf-btn" onClick={refresh} disabled={loading}>
                  <RotateCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
                </button>
                <a className="pf-btn" href={platform.url(handle)} target="_blank" rel="noreferrer">
                  Profile <ExternalLink size={12} />
                </a>
              </div>
            </div>

            {error ? (
              <div className="pf-error" role="alert">
                <span>{error}</span>
                <button type="button" className="pf-btn" onClick={refresh}>Try again</button>
              </div>
            ) : null}

            {data ? <View d={data} /> : loading ? <PlatformSkeleton /> : null}
          </>
        )}
      </div>
    </main>
  );
}

function PlatformSkeleton() {
  return (
    <div className="pf-skeleton" aria-busy="true" aria-label="Loading platform statistics">
      <div className="pf-stats">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="pf-stat pf-shimmer" />)}
      </div>
      <div className="pf-panel pf-panel--wide pf-shimmer" style={{ height: 210 }} />
    </div>
  );
}
