import { useMemo, useState } from "react";

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function formatDay(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** GitHub-style calendar for the last 53 weeks, or for one calendar year when `year` is given. */
export function Heatmap({ calendar, unit = "submissions", emptyNote, year }) {
  const [hover, setHover] = useState(null);

  const { weeks, monthLabels, total, activeDays, longestStreak, max } = useMemo(() => {
    const counts = new Map((calendar || []).map((d) => [d.date, d.count]));
    const today = new Date();
    const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
    const end = year ? new Date(Math.min(Date.UTC(year, 11, 31), todayUtc.getTime())) : todayUtc;
    const start = year ? new Date(Date.UTC(year, 0, 1)) : new Date(end.getTime() - 52 * 7 * DAY_MS);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay()); // back to Sunday

    const weekList = [];
    const labels = [];
    let sum = 0;
    let active = 0;
    let run = 0;
    let best = 0;
    let peak = 0;
    for (let cursor = new Date(start), w = 0; cursor <= end; w += 1) {
      const days = [];
      for (let dow = 0; dow < 7; dow += 1) {
        const date = isoDate(cursor);
        const inRange = cursor <= end;
        const count = inRange ? counts.get(date) || 0 : 0;
        const inYear = !year || cursor.getUTCFullYear() === year;
        if (inRange && inYear) {
          sum += count;
          if (count > 0) {
            active += 1;
            run += 1;
            best = Math.max(best, run);
          } else {
            run = 0;
          }
          peak = Math.max(peak, count);
          if (cursor.getUTCDate() === 1) labels.push({ week: w, label: MONTHS[cursor.getUTCMonth()] });
        }
        days.push({ date, count: inYear ? count : 0, inRange: inRange && inYear });
        cursor = new Date(cursor.getTime() + DAY_MS);
      }
      weekList.push(days);
    }
    return { weeks: weekList, monthLabels: labels, total: sum, activeDays: active, longestStreak: best, max: peak };
  }, [calendar, year]);

  const level = (count) => {
    if (!count) return 0;
    if (max <= 4) return Math.min(4, count);
    const ratio = count / max;
    if (ratio > 0.66) return 4;
    if (ratio > 0.33) return 3;
    if (ratio > 0.12) return 2;
    return 1;
  };

  return (
    <div className="pf-heatmap">
      <div className="pf-heatmap-summary">
        <span><strong>{total.toLocaleString()}</strong> {unit} {year ? `in ${year}` : "in the last year"}</span>
        <span><strong>{activeDays}</strong> active days</span>
        <span><strong>{longestStreak}</strong> day best streak</span>
      </div>
      <div className="pf-heatmap-scroll">
        <div className="pf-heatmap-grid" style={{ "--weeks": weeks.length }}>
          <div className="pf-heatmap-months" aria-hidden="true">
            {monthLabels.map((m) => (
              <span key={`${m.week}-${m.label}`} style={{ gridColumn: m.week + 1 }}>{m.label}</span>
            ))}
          </div>
          <div className="pf-heatmap-days" aria-hidden="true">
            <span>Mon</span>
            <span>Wed</span>
            <span>Fri</span>
          </div>
          <div className="pf-heatmap-cells" role="img" aria-label={`${total} ${unit} across ${activeDays} active days ${year ? `in ${year}` : "in the last year"}`}>
            {weeks.map((days, w) =>
              days.map((d, dow) => (
                <i
                  key={d.date}
                  className={`pf-cell pf-level-${level(d.count)}${d.inRange ? "" : " is-future"}`}
                  style={{ gridColumn: w + 1, gridRow: dow + 1 }}
                  onMouseEnter={d.inRange ? () => setHover(d) : undefined}
                  onMouseLeave={() => setHover(null)}
                />
              ))
            )}
          </div>
        </div>
      </div>
      <div className="pf-heatmap-foot">
        <span className="pf-heatmap-hover">
          {hover ? `${hover.count} ${unit} on ${formatDay(hover.date)}` : emptyNote || "Hover a day for details"}
        </span>
        <span className="pf-heatmap-legend" aria-hidden="true">
          Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`pf-cell pf-level-${l}`} />)} More
        </span>
      </div>
    </div>
  );
}

/** Rating over time with hover readout. */
export function RatingChart({ points, valueLabel = "Rating" }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  if (!points?.length) return <p className="pf-empty-note">No rated contests yet.</p>;

  const width = 640;
  const height = 220;
  const pad = { top: 16, right: 16, bottom: 26, left: 44 };
  const values = points.map((p) => p.rating);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const lo = Math.floor((min - span * 0.08) / 50) * 50;
  const hi = Math.ceil((max + span * 0.08) / 50) * 50;
  const x = (i) => pad.left + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (width - pad.left - pad.right);
  const y = (v) => pad.top + (1 - (v - lo) / Math.max(1, hi - lo)) * (height - pad.top - pad.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join(" ");
  const area = `${path} L${x(points.length - 1).toFixed(1)},${height - pad.bottom} L${x(0).toFixed(1)},${height - pad.bottom} Z`;
  const ticks = [0, 0.5, 1].map((t) => Math.round(lo + (hi - lo) * t));
  const active = hoverIndex != null ? points[hoverIndex] : points[points.length - 1];

  const onMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const rel = ((event.clientX - rect.left) / rect.width) * width;
    const ratio = (rel - pad.left) / (width - pad.left - pad.right);
    setHoverIndex(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))));
  };

  return (
    <div className="pf-rating-chart">
      <div className="pf-rating-readout">
        <strong>{active.rating}</strong>
        <span>{active.name}</span>
        <span>{formatDay(active.date)}{active.rank ? ` · Rank ${active.rank.toLocaleString()}` : ""}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} onMouseMove={onMove} onMouseLeave={() => setHoverIndex(null)} role="img" aria-label={`${valueLabel} history across ${points.length} contests`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} className="pf-grid-line" />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" className="pf-axis-text">{t}</text>
          </g>
        ))}
        <path d={area} className="pf-rating-area" />
        <path d={path} className="pf-rating-line" />
        {hoverIndex != null && (
          <>
            <line x1={x(hoverIndex)} x2={x(hoverIndex)} y1={pad.top} y2={height - pad.bottom} className="pf-hover-line" />
            <circle cx={x(hoverIndex)} cy={y(active.rating)} r="4.5" className="pf-rating-dot" />
          </>
        )}
        <text x={pad.left} y={height - 6} className="pf-axis-text">{formatDay(points[0].date)}</text>
        <text x={width - pad.right} y={height - 6} textAnchor="end" className="pf-axis-text">{formatDay(points[points.length - 1].date)}</text>
      </svg>
    </div>
  );
}

/** Horizontal bars, largest first. */
export function BarList({ items, limit = 8, format = (v) => v.toLocaleString(), total }) {
  if (!items?.length) return <p className="pf-empty-note">Nothing to show yet.</p>;
  const shown = items.slice(0, limit);
  const max = total || Math.max(...shown.map((i) => i.count), 1);
  return (
    <ul className="pf-bar-list">
      {shown.map((item) => (
        <li key={item.name}>
          <span className="pf-bar-label">{item.name}</span>
          <span className="pf-bar-track"><i style={{ width: `${Math.max(2, (item.count / max) * 100)}%`, background: item.color }} /></span>
          <span className="pf-bar-value">{format(item.count, item)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical columns, kept in the given order. */
export function ColumnChart({ items, labelKey = "name" }) {
  if (!items?.length) return <p className="pf-empty-note">Nothing to show yet.</p>;
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <div className="pf-columns" style={{ "--cols": items.length }}>
      {items.map((item) => (
        <div key={item[labelKey]} className="pf-column" title={`${item[labelKey]}: ${item.count}`}>
          <span className="pf-column-value">{item.count}</span>
          <span className="pf-column-bar"><i style={{ height: `${Math.max(3, (item.count / max) * 100)}%` }} /></span>
          <span className="pf-column-label">{item[labelKey]}</span>
        </div>
      ))}
    </div>
  );
}
