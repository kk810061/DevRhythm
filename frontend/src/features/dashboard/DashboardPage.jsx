import {
  Activity,
  Code2,
  ExternalLink,
  Flame,
  GitCommit,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useAppContext } from "../../shared/context/AppContext.jsx";
import ContributionSkyline from "../../components/ui/contribution-skyline.jsx";
import GridScan from "../../components/ui/GridScan.jsx";
import { PracticeStreakCard } from "./components/PracticeStreakCard.jsx";
import { DailyChallengeCard } from "./components/DailyChallengeCard.jsx";
import { computePracticeStreak } from "./utils/practiceStreak.js";
import { dayText, plural, solvedValue, sumDays } from "./utils/practiceText.js";
import { CompetitiveStandingCard } from "./components/CompetitiveStandingCard.jsx";
import { PlatformDeckSection } from "./components/PlatformDeckSection.jsx";
import { useTheme } from "../../shared/theme/theme.js";
import { PLATFORMS, platformLogo } from "../platforms/platformMeta.js";
import "./dashboard.css";

// Skyline levels run from least to most activity: pale-to-deep lime on light, deep-to-bright lime on dark.
// The skyline reads its own background to pick the set, so it follows the theme by itself.
const SKYLINE_PALETTE = {
  light: ["#d9f99d", "#a3e635", "#65a30d", "#3f6212"],
  dark: ["#365314", "#4d7c0f", "#84cc16", "#d9f99d"],
};

// Small logos for the skyline's hover panel. The panel is always dark, so the light logo variants are used.
const SKYLINE_PLATFORMS = Object.fromEntries(
  PLATFORMS.map((p) => [p.id, { name: p.name, logo: platformLogo(p, true) }]),
);

const NO_PRACTICE = { count: 0, submissions: 0, solved: 0, solvedUnknown: [], platforms: {} };

/** The masthead's animated grid. It reads the theme itself, so a theme switch re-renders only this,
 *  not the whole dashboard. */
function MastheadGridScan() {
  const { isDark } = useTheme();
  return (
    <GridScan
      className="dashboard-masthead-gridscan"
      aria-hidden="true"
      linesColor={isDark ? "#3a3b39" : "#d1d1cd"}
      scanColor={isDark ? "#b5b5ae" : "#555550"}
      cells={12}
      depth={3}
      depthFade={0.72}
      shading={0.22}
      reflection={0.12}
      points={false}
      scanDuration={3.2}
      scanDelay={1.0}
      scanDirection="forward"
      scanWidth={0.7}
      trail={0.32}
      glow={0.28}
      autoScan={true}
      clickEffect="none"
      lightMode={!isDark}
      dpr={1}
    />
  );
}

export function DashboardPage() {
  const {
    profile,
    growthStats,
    dailyChallenges,
    refreshDailyChallenge,
  } = useAppContext();

  const [timeRange, setTimeRange] = useState(14);
  const [hoveredPoint, setHoveredPoint] = useState(null);

  const platformHandles = {
    leetcode: (profile.platformHandles?.leetcode || "").trim(),
    codeforces: (profile.platformHandles?.codeforces || "").trim(),
    codechef: (profile.platformHandles?.codechef || "").trim(),
    geeksforgeeks: (profile.platformHandles?.geeksforgeeks || profile.platformHandles?.gfg || "").trim(),
    github: (profile.platformHandles?.github || "").trim(),
  };

  const syncedForHandle = (stats, handle) => {
    if (!stats) return {};
    // Only show stats that came from a live sync for this exact handle.
    if (handle && stats.handle && stats.handle.toLowerCase() === handle.toLowerCase()) {
      return stats;
    }
    return {};
  };

  // Display platform snapshots fetched for configured platforms
  const leetcode = syncedForHandle(growthStats.leetcode, platformHandles.leetcode);
  const codeforces = syncedForHandle(growthStats.codeforces, platformHandles.codeforces);
  const codechef = syncedForHandle(growthStats.codechef, platformHandles.codechef);
  const geeksforgeeks = syncedForHandle(growthStats.geeksforgeeks ?? growthStats.gfg, platformHandles.geeksforgeeks);

  const platformProblemsSolved =
    (Number(leetcode.solved) || 0) +
    (Number(codeforces.solved) || 0) +
    (Number(codechef.solved) || 0) +
    (Number(geeksforgeeks.solved) || 0);

  const totalProblemsSolved = platformProblemsSolved;

  // Only platforms with a handle on the profile get a row in the Total Solved breakdown.
  const solvedByPlatform = [
    ["LeetCode", platformHandles.leetcode, leetcode.solved],
    ["Codeforces", platformHandles.codeforces, codeforces.solved],
    ["CodeChef", platformHandles.codechef, codechef.solved],
    ["GeeksforGeeks", platformHandles.geeksforgeeks, geeksforgeeks.solved],
  ]
    .filter(([, handle]) => handle)
    .map(([name, , solved]) => [name, solved]);

  // 2. Dynamic Rolling Practice History Anchored to Today (Spanning Full 365-Day Skyline & Line Chart)
  // Cumulative calendar: every connected platform's full history, summed per day by the
  // server, plus activity logged in DevRhythm for platforms whose data isn't loaded.
  const activityMap = useMemo(() => {
    const map = new Map();
    const add = ({ date, count, submissions, solved, solvedUnknown = [], platforms }) => {
      const key = String(date).slice(0, 10);
      const existing = map.get(key) || { ...NO_PRACTICE, platforms: {} };
      existing.count += count;
      existing.submissions += submissions;
      existing.solved += solved;
      existing.solvedUnknown = [...existing.solvedUnknown, ...solvedUnknown];
      for (const [id, n] of Object.entries(platforms || {})) {
        if (Number(n) > 0) existing.platforms[id] = (existing.platforms[id] || 0) + Number(n);
      }
      map.set(key, existing);
    };

    for (const day of growthStats.platformActivity || []) {
      add({
        date: day.date,
        count: Number(day.count) || 0,
        submissions: Number(day.submissions) || 0,
        solved: Number(day.problemCount) || 0,
        solvedUnknown: day.solvedUnknown,
        platforms: day.platforms,
      });
    }

    // Activity logged in DevRhythm (e.g. marking the daily challenge solved) counts only for
    // platforms whose own data isn't loaded. For a connected platform its own record is the
    // truth: a mark without a real submission adds nothing, and a real one is already counted.
    const platformId = (name) => {
      const n = String(name || "").toLowerCase().replace(/\s+/g, "");
      return n === "gfg" ? "geeksforgeeks" : n;
    };
    const loaded = new Set(
      Object.entries(growthStats.platformActivitySources || {})
        .filter(([, source]) => source?.success)
        .map(([id]) => id),
    );
    for (const ev of growthStats.loggedEvents || []) {
      if (!ev?.date) continue;
      const id = platformId(ev.platform);
      if (loaded.has(id)) continue;
      const solved = Number(ev.problemsSolved) || 1;
      const practice = id === "github" ? 0 : solved;
      add({ date: ev.date, count: solved, submissions: practice, solved: practice, platforms: { [id]: solved } });
    }

    return map;
  }, [growthStats.platformActivity, growthStats.platformActivitySources, growthStats.loggedEvents]);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const formatDateKey = (d) => {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate(),
    ).padStart(2, "0")}`;
  };

  const trendDays = useMemo(() => {
    const list = [];
    for (let i = timeRange - 1; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = formatDateKey(d);
      const { submissions, solved, solvedUnknown } = activityMap.get(key) ?? NO_PRACTICE;
      const dayName = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
      list.push({
        date: key,
        displayDate: key.slice(5),
        dayName,
        submissions,
        solved,
        solvedUnknown,
      });
    }
    return list;
  }, [timeRange, today, activityMap]);

  const rangeTotals = useMemo(() => sumDays(trendDays), [trendDays]);

  const rangeActiveDays = useMemo(() => {
    // GitHub-only days don't count as practice.
    return trendDays.filter((day) => day.submissions > 0).length;
  }, [trendDays]);

  const rangeVelocity = (rangeTotals.submissions / timeRange).toFixed(1);
  const consistencyPercent = Math.round((rangeActiveDays / timeRange) * 100);

  const peakDay = useMemo(() => {
    let peak = { dayName: "—", submissions: 0 };
    trendDays.forEach((d) => {
      if (d.submissions > peak.submissions) {
        peak = d;
      }
    });
    return peak;
  }, [trendDays]);

  // 365-day Skyline Data derived from real activity
  const skylineData = useMemo(() => {
    const list = [];
    for (let i = 364; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = formatDateKey(d);
      const row = activityMap.get(key);
      list.push({ date: key, count: row?.count || 0, platforms: row?.platforms || {} });
    }
    return list;
  }, [today, activityMap]);

  // SVG Chart Geometry
  const chartHeight = 150;
  const chartWidth = 720;
  const paddingX = 30;
  const paddingY = 24;
  const innerWidth = chartWidth - paddingX * 2;
  const innerHeight = chartHeight - paddingY * 2;

  const maxSubmissionsInTrend = Math.max(
    4,
    ...trendDays.map((d) => d.submissions)
  );

  const chartPoints = useMemo(() => {
    const step = innerWidth / (trendDays.length - 1 || 1);
    return trendDays.map((day, idx) => {
      const x = paddingX + idx * step;
      const y =
        paddingY +
        innerHeight -
        (day.submissions / maxSubmissionsInTrend) * innerHeight;
      return { ...day, x, y };
    });
  }, [trendDays, innerWidth, innerHeight, maxSubmissionsInTrend]);

  const chartLinePath = useMemo(() => {
    if (!chartPoints.length) return "";
    return chartPoints
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
  }, [chartPoints]);

  const chartAreaPath = useMemo(() => {
    if (!chartPoints.length) return "";
    const firstX = chartPoints[0].x.toFixed(1);
    const lastX = chartPoints[chartPoints.length - 1].x.toFixed(1);
    const baseline = (paddingY + innerHeight).toFixed(1);
    return `${chartLinePath} L ${lastX},${baseline} L ${firstX},${baseline} Z`;
  }, [chartPoints, chartLinePath, innerHeight]);


  const leetcodeCalendarSource = growthStats.platformActivitySources?.leetcode?.calendarSource;
  const leetcodeCalendarNote =
    leetcodeCalendarSource === "recent"
      ? "Your LeetCode heatmap is private, so only your most recent accepted problems are counted. Make it public in LeetCode's privacy settings to include your full history."
      : leetcodeCalendarSource === "hidden"
        ? "Your LeetCode heatmap is private, so LeetCode activity can't be counted. Make it public in LeetCode's privacy settings to include it."
        : null;

  // Streaks come from submissions on any coding platform (GitHub excluded), not just logged activity.
  const practiceStreak = useMemo(
    () => computePracticeStreak((key) => activityMap.get(key)?.submissions || 0, today),
    [activityMap, today],
  );

  return (
    <main className="page-content dashboard-page">

      <section className="dashboard-masthead" aria-labelledby="dashboard-title">
        <MastheadGridScan />
        <div className="dashboard-intro">
          <h1 id="dashboard-title" className="dashboard-title">
            Your practice.<br />
            <em>In full view.</em>
          </h1>
          <p className="dashboard-subtitle">
            Synchronized problem-solving data, competitive programming metrics, and
            daily developer momentum brought into one unified engineering dashboard.
          </p>

        </div>

        <div className="dashboard-hero-metrics" aria-label="Key Developer Metrics">

          <article className="dashboard-metric-card">
            <div className="dashboard-metric-head">
              <span className="dashboard-metric-label">TOTAL SOLVED</span>
              <span className="dashboard-metric-icon">
                <Code2 size={15} />
              </span>
            </div>
            <div className="dashboard-metric-split">
              <div className="dashboard-metric-val">
                {totalProblemsSolved.toLocaleString()}
              </div>
              {solvedByPlatform.length > 0 ? (
                <dl className="dashboard-metric-breakdown" aria-label="Solved by platform">
                  {solvedByPlatform.map(([name, solved]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{typeof solved === "number" ? solved.toLocaleString() : "—"}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="dashboard-metric-empty">Connect a platform to see a breakdown</p>
              )}
            </div>
          </article>

          <article className="dashboard-metric-card">
            <div className="dashboard-metric-head">
              <span className="dashboard-metric-label">PRACTICE VELOCITY</span>
              <span className="dashboard-metric-icon">
                <TrendingUp size={15} style={{ color: "var(--status-info)" }} />
              </span>
            </div>
            <div className="dashboard-metric-val">
              {rangeVelocity}
              <small>/day</small>
            </div>
            <div className="dashboard-metric-sub">
              {plural(rangeTotals.submissions, "submission")} in the last {timeRange} days
            </div>
          </article>

          <article className="dashboard-metric-card">
            <div className="dashboard-metric-head">
              <span className="dashboard-metric-label">CONSISTENCY</span>
              <span className="dashboard-metric-icon">
                <Flame size={15} style={{ color: "var(--status-flame)" }} />
              </span>
            </div>
            <div className="dashboard-metric-val">
              {consistencyPercent}
              <small>%</small>
            </div>
            <div className="dashboard-metric-sub dashboard-metric-sub--split">
              <span>{rangeActiveDays}/{timeRange} active days</span>
              <span>Best: {practiceStreak.best?.days ?? 0}d run</span>
            </div>
          </article>

          <CompetitiveStandingCard leetcode={leetcode} codeforces={codeforces} codechef={codechef} />
        </div>
      </section>

      <section className="dashboard-trend-section" aria-labelledby="rhythm-heading">
        <header className="dashboard-trend-header">
          <div className="dashboard-trend-title-block">
            <h2 id="rhythm-heading">Practice Rhythm &amp; Velocity</h2>
            {leetcodeCalendarNote && (
              <p className="dashboard-trend-note" role="note">{leetcodeCalendarNote}</p>
            )}
          </div>

          <div className="dashboard-range-pills" role="tablist" aria-label="Time range selector">
            {[7, 14, 30].map((range) => (
              <button
                key={range}
                type="button"
                role="tab"
                aria-selected={timeRange === range}
                className={`dashboard-range-pill ${timeRange === range ? "is-active" : ""}`}
                onClick={() => setTimeRange(range)}
              >
                {range} Days
              </button>
            ))}
          </div>
        </header>

        <div className="dashboard-trend-grid">

          <div className="dashboard-chart-box">
            <div className="dashboard-chart-summary">
              <div className="chart-stat-item">
                <span className="chart-stat-label">SUBMISSIONS</span>
                <span className="chart-stat-val">
                  {rangeTotals.submissions} <small>right or wrong</small>
                </span>
              </div>
              <div className="chart-stat-item">
                <span className="chart-stat-label">SOLVED</span>
                <span className="chart-stat-val">
                  {solvedValue(rangeTotals)} <small>problems</small>
                </span>
              </div>
              <div className="chart-stat-item">
                <span className="chart-stat-label">ACTIVE DAYS</span>
                <span className="chart-stat-val">
                  {rangeActiveDays} / {timeRange} <small>({consistencyPercent}%)</small>
                </span>
              </div>
              <div className="chart-stat-item">
                <span className="chart-stat-label">BUSIEST DAY</span>
                <span className="chart-stat-val">
                  {peakDay.submissions} <small>submitted ({peakDay.dayName})</small>
                </span>
              </div>
            </div>

            <div className="dashboard-svg-wrap">
              <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`Submissions per day over the last ${timeRange} days`}>
                <defs>
                  <linearGradient id="velocity-gradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" style={{ stopColor: "var(--chart-ink)" }} stopOpacity="0.18" />
                    <stop offset="100%" style={{ stopColor: "var(--chart-ink)" }} stopOpacity="0.00" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = paddingY + innerHeight * (1 - ratio);
                  return (
                    <line
                      key={ratio}
                      x1={paddingX}
                      x2={chartWidth - paddingX}
                      y1={y}
                      y2={y}
                      className="chart-axis-line"
                    />
                  );
                })}

                <path d={chartAreaPath} fill="url(#velocity-gradient)" />
                <path d={chartLinePath} className="chart-path-line" />

                {chartPoints.map((point, index) => {
                  const showLabel =
                    timeRange <= 14 ? true : index % 3 === 0 || index === chartPoints.length - 1;
                  return (
                    <g
                      key={point.date}
                      className="chart-point-group"
                      onMouseEnter={() => setHoveredPoint(point)}
                      onMouseLeave={() => setHoveredPoint(null)}
                    >
                      <circle cx={point.x} cy={point.y} r={point.submissions > 0 ? 3.8 : 2.5} />
                      {showLabel && (
                        <text
                          x={point.x}
                          y={chartHeight - 6}
                          textAnchor="middle"
                          className="chart-point-label"
                        >
                          {point.displayDate}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {hoveredPoint && (
                <div
                  className="chart-hover-card"
                  style={{
                    "--x": `${(hoveredPoint.x / chartWidth) * 100}%`,
                    top: `${(hoveredPoint.y / chartHeight) * 100}%`,
                  }}
                >
                  <span><strong>{hoveredPoint.date}</strong> ({hoveredPoint.dayName})</span>
                  <span>{dayText(hoveredPoint)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="dashboard-focus-station">
            <PracticeStreakCard streak={practiceStreak} dayOn={(key) => activityMap.get(key) ?? NO_PRACTICE} />

            <DailyChallengeCard challenges={dailyChallenges} onRetry={refreshDailyChallenge} />
          </div>
        </div>
      </section>

      <section className="dashboard-workspace" aria-label="Practice Activity">

        <div className="dashboard-skyline-panel">
          <div className="dashboard-panel-bar">
            <span className="dashboard-panel-title">
              <GitCommit size={14} />
              ACTIVITY FIELD · 365-DAY SKYLINE
            </span>
            <span className="dashboard-panel-hint">DRAG TO ORBIT · HOVER TO INSPECT</span>
          </div>

          <div className="skyline-canvas-box">
            <ContributionSkyline
              endDate={today}
              data={skylineData}
              title={<span className="home-skyline-title">DevRhythm Activity Skyline</span>}
              palette={SKYLINE_PALETTE}
              unit="activity"
              unitPlural="activities"
              platformMeta={SKYLINE_PLATFORMS}
              defaultView="3d"
              defaultYaw={26}
              zoom={1}
              maxHeight={290}
              className="skyline-with-grid"
            />
          </div>
        </div>

      </section>

      <PlatformDeckSection />

    </main>
  );
}
