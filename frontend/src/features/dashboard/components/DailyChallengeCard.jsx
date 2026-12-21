import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useState } from "react";
import { useTheme } from "../../../shared/theme/theme.js";
import { PLATFORMS, platformLogo } from "../../platforms/platformMeta.js";

// Platforms that publish a problem of the day, in the order the arrows step through.
const SOURCES = [
  { id: "leetcode", label: "LeetCode", empty: "today's challenge" },
  { id: "geeksforgeeks", label: "GFG", empty: "today's Problem of the Day" },
];

/** Today's problem from each platform that has one; the arrows flip between platforms. */
export function DailyChallengeCard({ challenges, onRetry }) {
  const { isDark } = useTheme();
  const [index, setIndex] = useState(0);
  const active = SOURCES[index];
  const activeId = active.id;
  const platform = PLATFORMS.find((p) => p.id === activeId);
  const step = (delta) => setIndex((i) => (i + delta + SOURCES.length) % SOURCES.length);

  return (
    <div className="focus-challenge-card challenge-carousel">
      <div className="focus-card-head">
        <span className="focus-card-kicker">DAILY CHALLENGE</span>
        <span
            className="challenge-platform"
            style={{ "--pc": isDark ? platform.darkColor : platform.color }}
            aria-live="polite"
          >
            <img src={platformLogo(platform, isDark)} alt="" draggable={false} />
            {active.label}
        </span>
      </div>

      <button
        type="button"
        className="challenge-nav-btn is-prev"
        onClick={() => step(-1)}
        aria-label={`Previous platform (showing ${index + 1} of ${SOURCES.length})`}
      >
        <ChevronLeft size={14} aria-hidden="true" />
      </button>
      <button type="button" className="challenge-nav-btn is-next" onClick={() => step(1)} aria-label="Next platform">
        <ChevronRight size={14} aria-hidden="true" />
      </button>

      {/* Every platform's problem sits in the same grid cell and only the chosen one shows, so the
          card is always as tall as the tallest problem and switching never resizes it. */}
      <div className="challenge-body">
        {SOURCES.map((source) => (
          <ChallengeSlide
            key={source.id}
            source={source}
            state={challenges?.[source.id] || {}}
            isActive={source.id === activeId}
            onRetry={onRetry}
          />
        ))}
      </div>
    </div>
  );
}

function ChallengeSlide({ source, state, isActive, onRetry }) {
  const challenge = state.data;
  return (
    <div className={`challenge-slide${isActive ? " is-active" : ""}`} aria-hidden={isActive ? undefined : "true"} inert={isActive ? undefined : ""}>
      {challenge ? (
        <>
          <div className="challenge-title">{challenge.title}</div>

          <div className="challenge-tags">
            {challenge.difficulty && (
              <span className={`challenge-tag challenge-tag--${challenge.difficulty.toLowerCase()}`}>
                {challenge.difficulty}
              </span>
            )}
            {challenge.category && <span className="challenge-tag challenge-tag--topic">{challenge.category}</span>}
            {challenge.accuracy != null && (
              <span className="challenge-tag challenge-tag--topic">{Math.round(challenge.accuracy)}% accuracy</span>
            )}
          </div>

          <div className="challenge-actions">
            <a href={challenge.link} target="_blank" rel="noreferrer" className="challenge-btn-link challenge-btn-link--wide">
              Open Problem
              <ExternalLink size={12} />
            </a>
          </div>
        </>
      ) : (
        <div className="challenge-title" role={isActive ? "status" : undefined} style={{ fontSize: 13, fontWeight: 500 }}>
          {state.loading !== false ? `Loading ${source.empty}…` : (
            <>
              <span style={{ display: "block", marginBottom: 8 }}>
                Couldn't load {source.empty}{state.error ? `: ${state.error}` : "."}
              </span>
              <button type="button" className="challenge-btn-link" onClick={() => onRetry(source.id)}>
                Try again
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
