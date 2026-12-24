import { Flame } from "lucide-react";
import { useState } from "react";
import { dayText, plural } from "../utils/practiceText.js";

const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const LONG_DATE = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const RANGE_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const parse = (key) => new Date(`${key}T00:00:00`);

function rangeText({ start, end }) {
  if (start === end) return RANGE_DATE.format(parse(start));
  const a = parse(start);
  const b = parse(end);
  // Drop the first year when both ends share it: "2 Dec – 11 Dec 2026".
  const first = a.getFullYear() === b.getFullYear() ? SHORT_DATE.format(a) : RANGE_DATE.format(a);
  return `${first} – ${RANGE_DATE.format(b)}`;
}

/**
 * Current run of days with a submission on any coding platform, the best run, and the last
 * 14 days. `dayOn(dateKey)` returns that day's { submissions, solved, solvedUnknown }.
 */
export function PracticeStreakCard({ streak, dayOn }) {
  const { current, best } = streak;
  const recent = streak.recent.map((date) => ({ date, ...dayOn(date) }));
  const [focused, setFocused] = useState(null);
  const tip = focused != null ? recent[focused] : null;

  return (
    <div className="focus-goal-card streak-card">
      <div className="focus-card-head">
        <span className="focus-card-kicker">PRACTICE STREAK</span>
        <span className="dashboard-metric-icon" aria-hidden="true">
          <Flame size={14} style={{ color: "var(--status-flame)" }} />
        </span>
      </div>

      <div className="streak-row">
        <div className="goal-numbers">
          <span className="goal-current">{current}</span>
          <span className="goal-target">{current === 1 ? "day" : "days"} current</span>
        </div>

        <div className="streak-days">
          <ol className="streak-strip" aria-label="Practice on each of the last 14 days" onMouseLeave={() => setFocused(null)}>
            {recent.map((d, i) => (
              <li
                key={d.date}
                tabIndex={0}
                className={`${d.submissions > 0 ? "is-active" : ""}${focused === i ? " is-focused" : ""}`}
                aria-label={`${LONG_DATE.format(parse(d.date))}: ${dayText(d)}`}
                onMouseEnter={() => setFocused(i)}
                onFocus={() => setFocused(i)}
                onBlur={() => setFocused(null)}
              />
            ))}
          </ol>
          {tip && (
            <div className="streak-tip" role="tooltip" style={{ "--i": focused, "--n": recent.length }}>
              <span className="streak-tip-date">{LONG_DATE.format(parse(tip.date))}</span>
              <strong>{dayText(tip)}</strong>
            </div>
          )}
          <div className="streak-strip-axis" aria-hidden="true">
            <span>{SHORT_DATE.format(parse(recent[0].date))}</span>
            <span>Today</span>
          </div>
        </div>
      </div>

      <div className="streak-best">
        <span className="streak-best-label">Best streak</span>
        {best ? (
          <>
            <strong>{plural(best.days, "day")}</strong>
            <span className="streak-best-meta">
              {rangeText(best)} · {plural(best.submissions, "submission")}
            </span>
          </>
        ) : (
          <span className="streak-best-meta">No streak in the last year yet</span>
        )}
      </div>
    </div>
  );
}
