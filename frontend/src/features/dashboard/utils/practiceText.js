// Wording for practice counts. `solvedUnknown` lists the platforms that don't show every
// problem solved, which makes `solved` a minimum.

export const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

/** A solved count on its own: "12", "12+" when it is a minimum, "—" when nothing is known. */
export function solvedValue({ solved, solvedUnknown }) {
  if (!solvedUnknown.length) return solved.toLocaleString();
  return solved > 0 ? `${solved.toLocaleString()}+` : "—";
}

/** One day in words: "5 submissions · 2 solved". */
export function dayText({ submissions, solved, solvedUnknown }) {
  if (!submissions) return "No submissions";
  const made = plural(submissions, "submission");
  if (!solvedUnknown.length) return `${made} · ${solved.toLocaleString()} solved`;
  return solved > 0 ? `${made} · at least ${solved.toLocaleString()} solved` : made;
}

/** Totals over a list of days, with every platform that hid something on any of them. */
export function sumDays(days) {
  return {
    submissions: days.reduce((total, d) => total + d.submissions, 0),
    solved: days.reduce((total, d) => total + d.solved, 0),
    solvedUnknown: [...new Set(days.flatMap((d) => d.solvedUnknown))],
  };
}
