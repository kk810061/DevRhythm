import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Eye, RotateCw, Sparkles, TrendingUp } from "lucide-react";
import { ErrorState } from "../../shared/components/ErrorState.jsx";
import { createWeekInsight, fetchWeekInsight } from "../../shared/services/aiCoachService.js";
import { PLATFORMS } from "../platforms/platformMeta.js";
import { CoachSkeleton } from "./CoachSections.jsx";
import { formatAge, formatWeek, weekTiles } from "./utils/weekStats.js";

const POINT_KINDS = {
  win: { label: "Went well", icon: TrendingUp },
  watch: { label: "Keep an eye on", icon: Eye },
  next: { label: "Do next", icon: ArrowRight },
};

const platformNames = (ids = []) => ids.map((id) => PLATFORMS.find((p) => p.id === id)?.name || id).join(", ");

/** The last 7 days, reviewed by AI: what went well, what to watch and what to do next. */
export function WeekSummary() {
  const [state, setState] = useState({ status: "loading", configured: true, insight: null, error: "", notice: "" });
  const { status, configured, insight, error, notice } = state;
  const isWriting = status === "writing";

  const load = useCallback(() => {
    fetchWeekInsight().then(
      (data) => setState({ status: "ready", configured: data.configured, insight: data.insight, error: "" }),
      (err) => setState((prev) => ({ ...prev, status: "failed", error: err.message })),
    );
  }, []);

  useEffect(load, [load]);

  const retryLoad = () => {
    setState((prev) => ({ ...prev, status: "loading", error: "" }));
    load();
  };

  const write = () => {
    setState((prev) => ({ ...prev, status: "writing", error: "", notice: "" }));
    createWeekInsight().then(
      (data) => setState({
        status: "ready",
        configured: true,
        insight: data.insight,
        error: "",
        notice: data.unchanged ? "Your stats haven't changed since this was written." : "",
      }),
      (err) => setState((prev) => ({ ...prev, status: "ready", error: err.message })),
    );
  };

  if (status === "loading") return <CoachSkeleton label="Loading your week summary" />;
  if (status === "failed") {
    return <ErrorState compact title="Couldn't load your week summary" message={error} onRetry={retryLoad} />;
  }

  return (
    <div className="ai-week" aria-busy={isWriting}>
      {insight ? (
        <div className="ai-week-head">
          <span className="ai-meta">
            {formatWeek(insight.weekStart, insight.weekEnd)} · Written {formatAge(insight.generatedAt)}
            {notice ? <span className="ai-notice" aria-hidden="true">{notice}</span> : null}
          </span>
          {configured ? (
            <button type="button" className="button button-secondary button-sm" onClick={write} disabled={isWriting}>
              <RotateCw size={13} className={isWriting ? "ai-spin" : ""} aria-hidden="true" />
              {isWriting ? "Writing…" : "Refresh"}
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="ai-error" role="alert">{error}</p> : null}

      <p className="sr-only" role="status">{isWriting ? "Writing your summary" : notice}</p>

      {insight ? <WeekInsight insight={insight} isWriting={isWriting} /> : null}

      {!insight && isWriting ? (
        <>
          <p className="ai-meta">Gathering your stats and writing. This can take up to a minute.</p>
          <CoachSkeleton label="Writing your summary" />
        </>
      ) : null}

      {!insight && !isWriting ? (
        configured ? (
          <div className="ai-start">
            <p>See what went well in the last 7 days, what needs attention, and what to do next.</p>
            <button type="button" className="button button-primary" onClick={write}>
              <Sparkles size={15} aria-hidden="true" /> Review my week
            </button>
          </div>
        ) : (
          <p className="ai-start">AI Coach isn&apos;t set up on this server yet.</p>
        )
      ) : null}

      <p className="ai-disclosure">
        Your practice stats are sent to Groq or Google Gemini to write this. Your name, email and usernames are not. AI can make mistakes.
      </p>
    </div>
  );
}

function WeekInsight({ insight, isWriting }) {
  const missing = [
    insight.solvedUnknown?.length
      ? `${platformNames(insight.solvedUnknown)} doesn't show every problem you solved this week, so only submissions are counted there.`
      : "",
    insight.unavailable?.length ? `Couldn't reach ${platformNames(insight.unavailable)}.` : "",
    insight.hidden?.length ? `Daily activity on ${platformNames(insight.hidden)} isn't public, so it isn't counted.` : "",
  ].filter(Boolean).join(" ");

  return (
    <div className={`ai-insight ${isWriting ? "is-stale" : ""}`}>
      <p className="ai-headline">{insight.headline}</p>
      <p className="ai-summary">{insight.summary}</p>

      <dl className="ai-stats">
        {weekTiles(insight.totals, platformNames(insight.solvedFrom)).map((tile) => (
          <div key={tile.label}>
            <dt>{tile.label}</dt>
            <dd>{tile.value}</dd>
            <dd className="ai-stat-note">{tile.note}</dd>
          </div>
        ))}
      </dl>
      {missing ? <p className="ai-meta">{missing}</p> : null}

      <ul className="ai-points">
        {(insight.points || []).map((point, i) => {
          const { label, icon: Icon } = POINT_KINDS[point.kind] || POINT_KINDS.next;
          return (
            <li key={i} className={`ai-point ai-point--${point.kind}`}>
              <span className="ai-point-kind"><Icon size={14} aria-hidden="true" /> {label}</span>
              <h4>{point.title}</h4>
              <p>{point.detail}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
