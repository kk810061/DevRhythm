const CACHE_TTL_MS = 10 * 60 * 1000;
let cachedContests = null;
let lastCacheTime = 0;

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toDateKeyIST(date) {
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function formatTimeIST(date, durationHours = null) {
  const timeStr = date.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return durationHours ? `${timeStr} IST (${durationHours} hrs)` : `${timeStr} IST`;
}

export async function fetchCodeforcesContests() {
  try {
    const res = await fetch("https://codeforces.com/api/contest.list?gym=false", {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];

    const json = await res.json();
    if (json.status !== "OK" || !Array.isArray(json.result)) return [];

    const active = json.result.filter(
      (c) => c.phase === "BEFORE" || c.phase === "CODING",
    );

    return active.map((c) => {
      const startTime = new Date(c.startTimeSeconds * 1000);
      const durationHours = Math.round((c.durationSeconds / 3600) * 10) / 10;
      const isLive = c.phase === "CODING";

      return {
        id: `cf-${c.id}`,
        title: c.name,
        organizer: "Codeforces",
        type: "Contest",
        date: toDateKeyIST(startTime),
        time: formatTimeIST(startTime, durationHours),
        startsAt: startTime.toISOString(),
        link: `https://codeforces.com/contestRegistration/${c.id}`,
        status: isLive ? "Live" : "Upcoming",
        description: `Official rated algorithmic contest on Codeforces. Duration: ${durationHours} hours.`,
        tags: ["Competitive Programming", "Codeforces", "Rated"],
        isReminderSet: false,
      };
    });
  } catch (err) {
    console.warn("[ContestService] Codeforces fetch warning:", err.message);
    return [];
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const LEETCODE_HORIZON_DAYS = 28;

// LeetCode's API only lists its next weekly and next biweekly contest. Both run
// on a fixed schedule, so the following rounds are projected from these anchors.
// The fallback anchors (Weekly 533, Biweekly 198) keep the calendar filled when
// LeetCode's API is unreachable.
const LEETCODE_SERIES = [
  { kind: "Weekly", slug: "weekly-contest", periodDays: 7, fallback: { number: 533, startTime: 1797733800 } },
  { kind: "Biweekly", slug: "biweekly-contest", periodDays: 14, fallback: { number: 198, startTime: 1797690600 } },
];
const LEETCODE_DURATION_SECONDS = 5400;

function leetCodeEvent({ kind, slug, number, startMs, durationSeconds, now, projected }) {
  const durationHours = Math.round((durationSeconds / 3600) * 10) / 10;
  const isLive = now >= startMs && now <= startMs + durationSeconds * 1000;
  const titleSlug = `${slug}-${number}`;
  const startTime = new Date(startMs);

  return {
    id: `lc-${titleSlug}`,
    title: `${kind} Contest ${number}`,
    organizer: "LeetCode",
    type: "Contest",
    date: toDateKeyIST(startTime),
    time: formatTimeIST(startTime, durationHours),
    startsAt: startTime.toISOString(),
    link: `https://leetcode.com/contest/${titleSlug}`,
    status: isLive ? "Live" : "Upcoming",
    description: projected
      ? `4 algorithmic problems, rated for your LeetCode contest rating. LeetCode opens registration for this round closer to the date.`
      : "4 algorithmic problems, rated for your LeetCode contest rating.",
    tags: ["LeetCode", "Algorithms", "DSA", "Rated", kind],
    isReminderSet: false,
  };
}

export function buildLeetCodeSchedule(apiContests = [], now = Date.now(), horizonDays = LEETCODE_HORIZON_DAYS) {
  const horizon = now + horizonDays * DAY_MS;
  const events = [];

  for (const series of LEETCODE_SERIES) {
    const pattern = new RegExp(`^${series.kind} Contest (\\d+)$`, "i");
    const fromApi = (apiContests || [])
      .map((c) => {
        const match = typeof c?.title === "string" ? c.title.trim().match(pattern) : null;
        return match && Number.isFinite(c.startTime)
          ? { number: Number(match[1]), startTime: c.startTime, duration: c.duration }
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.startTime - b.startTime)[0];

    const anchor = fromApi || series.fallback;
    const durationSeconds = fromApi?.duration || LEETCODE_DURATION_SECONDS;
    const periodMs = series.periodDays * DAY_MS;

    // Move the anchor forward past rounds that have already ended (only the
    // fallback anchor can be in the past).
    let number = anchor.number;
    let startMs = anchor.startTime * 1000;
    if (startMs + durationSeconds * 1000 < now) {
      const skip = Math.ceil((now - startMs - durationSeconds * 1000) / periodMs);
      number += skip;
      startMs += skip * periodMs;
    }

    for (let k = 0; startMs <= horizon; k++) {
      events.push(
        leetCodeEvent({
          kind: series.kind,
          slug: series.slug,
          number,
          startMs,
          durationSeconds,
          now,
          projected: !fromApi || k > 0,
        }),
      );
      number += 1;
      startMs += periodMs;
    }
  }

  return events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export async function fetchLeetCodeContests(now = Date.now()) {
  let apiContests = [];
  try {
    const query = `
      query topTwoContests {
        topTwoContests {
          title
          titleSlug
          startTime
          duration
        }
      }
    `;

    const res = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: {
        ...BROWSER_HEADERS,
        "Content-Type": "application/json",
        Referer: "https://leetcode.com/contest/",
      },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(6000),
    });

    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data?.topTwoContests)) apiContests = json.data.topTwoContests;
    } else {
      console.warn(`[ContestService] LeetCode contests returned HTTP ${res.status}; using the regular schedule.`);
    }
  } catch (err) {
    console.warn("[ContestService] LeetCode fetch warning; using the regular schedule:", err.message);
  }

  return buildLeetCodeSchedule(apiContests, now);
}

export async function fetchCodeChefContests() {
  try {
    const res = await fetch(
      "https://www.codechef.com/api/list/contests/all?sort_by=START&sorting_order=asc&offset=0&mode=all",
      {
        headers: BROWSER_HEADERS,
        signal: AbortSignal.timeout(6000),
      },
    );

    if (!res.ok) return [];

    const json = await res.json();
    const future = Array.isArray(json.future_contests) ? json.future_contests : [];
    const present = Array.isArray(json.present_contests) ? json.present_contests : [];
    const list = [...present, ...future];

    return list.slice(0, 8).map((c) => {
      const startTime = new Date(c.contest_start_date_iso || c.contest_start_date);
      const durationHours = c.contest_duration
        ? Math.round((parseInt(c.contest_duration, 10) / 60) * 10) / 10
        : null;
      const isLive = present.some((p) => p.contest_code === c.contest_code);

      return {
        id: `cc-${c.contest_code}`,
        title: c.contest_name || `CodeChef Starters ${c.contest_code}`,
        organizer: "CodeChef",
        type: "Contest",
        date: toDateKeyIST(startTime),
        time: formatTimeIST(startTime, durationHours),
        startsAt: isNaN(startTime.getTime()) ? null : startTime.toISOString(),
        link: `https://www.codechef.com/${c.contest_code}`,
        status: isLive ? "Live" : "Upcoming",
        description: `Rated competitive coding round on CodeChef across Div 1, Div 2, Div 3, and Div 4.`,
        tags: ["CodeChef", "Competitive Programming", "Starters"],
        isReminderSet: false,
      };
    });
  } catch (err) {
    console.warn("[ContestService] CodeChef fetch warning:", err.message);
    return [];
  }
}

// GFG's weekly contest runs every Sunday at 7:00 PM IST (13:30 UTC).
export function getGeeksforGeeksContests(now = Date.now()) {
  const events = [];
  const [y, m, d] = toDateKeyIST(new Date(now)).split("-").map(Number);

  for (let i = 0; i < 28 && events.length < 3; i++) {
    const start = new Date(Date.UTC(y, m - 1, d + i, 13, 30));
    if (start.getUTCDay() !== 0) continue;
    const dateKey = toDateKeyIST(start);

    events.push({
      id: `gfg-weekly-${dateKey}`,
      title: `GFG Weekly Coding Contest`,
      organizer: "GeeksforGeeks",
      type: "Contest",
      date: dateKey,
      time: "07:00 pm IST (1.5 hrs)",
      startsAt: start.toISOString(),
      link: "https://practice.geeksforgeeks.org/events/rec/gfg-weekly-coding-contest",
      status: "Upcoming",
      description:
        "3 DSA challenges rated for GeeksforGeeks overall leaderboard.",
      tags: ["GeeksforGeeks", "DSA", "Rated", "Weekly"],
      isReminderSet: false,
    });
  }

  return events;
}

function stripHtmlTags(input) {
  if (!input || typeof input !== "string") return "";
  let previous;
  let sanitized = input;
  do {
    previous = sanitized;
    sanitized = sanitized.replace(/<[^>]*>/g, "");
  } while (sanitized !== previous);
  return sanitized.trim();
}

export async function fetchDevpostHackathons() {
  try {
    const res = await fetch("https://devpost.com/api/hackathons", {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];

    const json = await res.json();
    const hackathons = Array.isArray(json.hackathons) ? json.hackathons : [];

    return hackathons.map((h) => {

      const rawPrize = stripHtmlTags(h.prize_amount);
      const themes = Array.isArray(h.themes) ? h.themes.map((t) => t.name) : ["Hackathon"];
      const location = h.displayed_location?.location || "Online";

      let eventDate = toDateKey(new Date());
      if (h.submission_period_dates) {

        const parts = h.submission_period_dates.split("-");
        const endDateStr = parts[parts.length - 1]?.trim();
        if (endDateStr) {
          const parsed = new Date(endDateStr);
          if (!isNaN(parsed.getTime())) {
            eventDate = toDateKey(parsed);
          }
        }
      }

      return {
        id: `devpost-${h.id}`,
        title: h.title,
        organizer: h.organization_name || "Devpost",
        type: "Hackathon",
        date: eventDate,
        time: h.time_left_to_submission ? `${h.time_left_to_submission} (Deadline)` : "All Day",
        link: h.url || `https://devpost.com/challenges`,
        status: h.open_state === "open" ? "Upcoming" : "Upcoming",
        description: `Devpost Hackathon with ${rawPrize ? `${rawPrize} in prizes` : "prizes"} · Location: ${location} · ${h.submission_period_dates || ""}`,
        tags: ["Hackathon", ...themes.slice(0, 3)],
        isReminderSet: false,
      };
    });
  } catch (err) {
    console.warn("[ContestService] Devpost hackathon fetch warning:", err.message);
    return [];
  }
}

// Order by day, then start time; events without a start time (hackathon
// deadlines) go last within their day.
export function compareEvents(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.startsAt && b.startsAt && a.startsAt !== b.startsAt) return a.startsAt < b.startsAt ? -1 : 1;
  if (Boolean(a.startsAt) !== Boolean(b.startsAt)) return a.startsAt ? -1 : 1;
  return (a.title || "").localeCompare(b.title || "");
}

export async function getAllRealContests(options = { force: false }) {
  const now = Date.now();
  if (!options.force && cachedContests && now - lastCacheTime < CACHE_TTL_MS) {
    return cachedContests;
  }

  const [cf, lc, cc, devpost] = await Promise.all([
    fetchCodeforcesContests().catch(() => []),
    fetchLeetCodeContests().catch(() => []),
    fetchCodeChefContests().catch(() => []),
    fetchDevpostHackathons().catch(() => []),
  ]);

  const gfg = getGeeksforGeeksContests();

  const combined = [...cf, ...lc, ...cc, ...devpost, ...gfg];

  combined.sort(compareEvents);

  cachedContests = combined;
  lastCacheTime = now;

  return combined;
}
