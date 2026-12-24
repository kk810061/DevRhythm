const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function compared(now, before) {
  const change = now - before;
  return change === 0 ? "Same as the week before" : `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than the week before`;
}

/**
 * Stat tiles for the week. A total the server couldn't work out (null) gets no tile, and the
 * week before is mentioned only when it was counted the same way.
 * `solvedOn` names the platforms whose solved problems could be counted.
 */
export function weekTiles(totals = {}, solvedOn = "") {
  const tiles = [];
  if (totals.problems != null) {
    tiles.push({
      label: "Problems solved",
      value: totals.problems,
      note: [solvedOn && `On ${solvedOn}`, totals.previousProblems != null && compared(totals.problems, totals.previousProblems)]
        .filter(Boolean).join(" · "),
    });
  }
  if (totals.submissions != null) {
    tiles.push({
      label: "Submissions",
      value: totals.submissions,
      note: totals.previousSubmissions != null ? compared(totals.submissions, totals.previousSubmissions) : "Right or wrong",
    });
  }
  if (totals.activeDays != null) tiles.push({ label: "Active days", value: `${totals.activeDays}/7`, note: "Across all platforms" });
  if (totals.contributions != null) tiles.push({ label: "GitHub contributions", value: totals.contributions, note: "In the last 7 days" });
  return tiles;
}

/** "Dec 17 – Dec 23" from two YYYY-MM-DD keys. */
export function formatWeek(start, end) {
  const format = (key) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return start && end ? `${format(start)} – ${format(end)}` : "";
}

export function formatAge(date, now = Date.now()) {
  const minutes = Math.floor((now - new Date(date).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${plural(minutes, "minute")} ago`;
  if (minutes < 24 * 60) return `${plural(Math.floor(minutes / 60), "hour")} ago`;
  return `${plural(Math.floor(minutes / (24 * 60)), "day")} ago`;
}
