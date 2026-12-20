import { bandFills, ladderBands, ladderPosition, rankFor } from "./ranks.js";
import "./rank-ladder.css";

/**
 * A platform's rank bands as equal tracks in their own colours, filled up to the
 * rating, with a solid pin for now and a dashed one for the peak.
 */
export function RankLadder({ ranks, rating, maxRating, describe = (r) => `${r.name}: ${r.from}+` }) {
  const rated = rating !== null && rating !== undefined;
  const bands = ladderBands(ranks, rating, maxRating);
  const fills = bandFills(rating, bands);
  const current = rankFor(ranks, rating);
  const showPeak = maxRating && maxRating !== rating;

  return (
    <div className="rank-ladder" role="img" aria-label={rated ? `Rating ${rating}, ${current.name}` : "Unrated"}>
      <div className="rank-bands" style={{ "--bands": bands.length }} aria-hidden="true">
        {bands.map((r, i) => (
          <span
            key={r.key}
            className={`rank-band${current?.key === r.key ? " is-current" : ""}`}
            style={{ "--r": r.color, "--fill": fills[i], "--i": i }}
            title={describe(r)}
          >
            <i />
            <b>{bands.length <= 6 ? r.name : r.short}</b>
          </span>
        ))}
      </div>
      {showPeak ? <span className="rank-marker is-peak" style={{ "--x": ladderPosition(maxRating, bands) }} aria-hidden="true" /> : null}
      {rated ? <span className="rank-marker" style={{ "--x": ladderPosition(rating, bands) }} aria-hidden="true" /> : null}
    </div>
  );
}
