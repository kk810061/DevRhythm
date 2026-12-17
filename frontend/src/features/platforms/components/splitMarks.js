const DIFFICULTIES = [
  { key: "easy", name: "Easy" },
  { key: "medium", name: "Medium" },
  { key: "hard", name: "Hard" },
];

/**
 * Splits 100 marks between difficulties in proportion to the problems solved, by largest
 * remainder, so they always add up to 100. Any difficulty with a solve gets at least one mark.
 * `levels` lists the difficulties as { key, name }; LeetCode's three are the default.
 */
export function splitMarks(solved, marks = 100, levels = DIFFICULTIES) {
  const total = levels.reduce((sum, { key }) => sum + (solved[key] || 0), 0);
  if (!total) return levels.map((d) => ({ ...d, count: 0, marks: 0 }));
  const parts = levels.map((d) => {
    const exact = ((solved[d.key] || 0) / total) * marks;
    return { ...d, count: solved[d.key] || 0, marks: Math.floor(exact), rest: exact % 1 };
  });
  for (const p of parts) if (p.count && !p.marks) p.marks = 1;
  let left = marks - parts.reduce((sum, p) => sum + p.marks, 0);
  const byRest = [...parts].sort((a, b) => b.rest - a.rest);
  for (let i = 0; left > 0; i = (i + 1) % byRest.length) {
    if (byRest[i].count) {
      byRest[i].marks += 1;
      left -= 1;
    }
  }
  while (left < 0) {
    const biggest = parts.reduce((a, b) => (b.marks > a.marks ? b : a));
    biggest.marks -= 1;
    left += 1;
  }
  return parts.map(({ rest: _rest, ...p }) => p);
}
