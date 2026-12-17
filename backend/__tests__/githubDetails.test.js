import { describe, it, expect } from "vitest";
import { summarizeGitHub, parseGitHubProfile } from "../src/services/platformDetailsService.js";

const NOW = Date.parse("2026-12-17T12:00:00Z");

const PROFILE_HTML = `
<div class="pinned-item-list-item-content"><span><a href="/tester/app" class="Link"><span class="repo">app</span></a></span></div>
<div class="pinned-item-list-item-content"><span><a href="/someorg/lib" class="Link"><span class="repo">lib</span></a></span></div>
<div class="d-flex flex-wrap">
  <a href="/tester?achievement=pull-shark&amp;tab=achievements" class="position-relative"><img src="https://example.test/pull-shark.png" width="64" alt="Achievement: Pull Shark" class="achievement-badge-sidebar" /><span class="Label achievement-tier-label achievement-tier-label--bronze">x2</span></a>
  <a href="/tester?achievement=yolo&amp;tab=achievements" class="position-relative"><img src="https://example.test/yolo.png" width="64" alt="Achievement: YOLO" class="achievement-badge-sidebar" /></a>
</div>
<div class="d-md-none"><a href="/tester?achievement=pull-shark&amp;tab=achievements" class="position-relative"><img src="https://example.test/pull-shark.png" width="64" alt="Achievement: Pull Shark" class="achievement-badge-sidebar" /></a></div>
`;

const repo = (name, extra = {}) => ({
  name,
  full_name: `tester/${name}`,
  html_url: `https://github.com/tester/${name}`,
  description: `${name} description`,
  language: "JavaScript",
  stargazers_count: 0,
  forks_count: 0,
  fork: false,
  pushed_at: "2026-01-01T00:00:00Z",
  ...extra,
});

const repos = [
  repo("app", { stargazers_count: 5, forks_count: 1, pushed_at: "2026-12-01T00:00:00Z" }),
  repo("tool", { language: "Python", stargazers_count: 2, pushed_at: "2026-11-01T00:00:00Z" }),
  repo("notes", { language: "Python", pushed_at: "2026-10-01T00:00:00Z" }),
  repo("forked", { fork: true, stargazers_count: 100, pushed_at: "2026-12-10T00:00:00Z" }),
];

const pr = (repoName, merged, created) => ({
  repository_url: `https://api.github.com/repos/${repoName}`,
  created_at: created,
  pull_request: { merged_at: merged ? created : null },
});

const lastYear = [
  { date: "2026-12-14", count: 2 },
  { date: "2026-12-15", count: 3 },
  { date: "2026-12-16", count: 1 },
  { date: "2026-12-17", count: 4 },
  { date: "2026-06-18", count: 9 },
];

const input = {
  user: { login: "tester", name: "Test Person", created_at: "2024-09-04T13:23:47Z", followers: 3, following: 1, public_repos: 4 },
  repos,
  lastYear,
  years: {
    2026: lastYear,
    2025: [{ date: "2025-03-01", count: 0 }],
    2024: [{ date: "2024-10-01", count: 7 }],
  },
  profile: parseGitHubProfile(PROFILE_HTML),
  search: {
    prs: {
      total: 4,
      items: [
        pr("someorg/lib", true, "2026-11-05T19:05:48Z"),
        pr("someorg/lib", false, "2026-10-01T00:00:00Z"),
        pr("other/site", true, "2026-04-03T05:50:09Z"),
        pr("tester/app", true, "2026-03-01T00:00:00Z"),
      ],
    },
    issues: 11,
    reviews: 2,
    commits: 190,
  },
};

describe("parseGitHubProfile", () => {
  it("reads pinned repositories and each achievement once, with its tier", () => {
    const { pinned, achievements } = parseGitHubProfile(PROFILE_HTML);
    expect(pinned).toEqual(["tester/app", "someorg/lib"]);
    expect(achievements).toEqual([
      { slug: "pull-shark", name: "Pull Shark", image: "https://example.test/pull-shark.png", tier: 2 },
      { slug: "yolo", name: "YOLO", image: "https://example.test/yolo.png", tier: null },
    ]);
  });

  it("returns empty lists for a page without them", () => {
    expect(parseGitHubProfile("<html></html>")).toEqual({ pinned: [], achievements: [] });
  });
});

describe("summarizeGitHub", () => {
  const r = summarizeGitHub(input, NOW);

  it("counts repositories, stars and languages from the user's own repositories", () => {
    expect(r).toMatchObject({ handle: "tester", ownRepos: 3, forkedRepos: 1, stars: 7, forks: 1, followers: 3 });
    expect(r.languages).toEqual([
      { name: "Python", count: 2 },
      { name: "JavaScript", count: 1 },
    ]);
  });

  it("works out contributions, streaks and the busiest day for the last year", () => {
    expect(r.totalContributions).toBe(19);
    expect(r.currentStreak).toBe(4);
    expect(r.activeDays).toBe(5);
    expect(r.busiestDay).toEqual({ date: "2026-06-18", count: 9 });
  });

  it("keeps only years with contributions", () => {
    expect(r.activeYears).toEqual([2026, 2024]);
    expect(r.yearTotals).toMatchObject({ 2026: 19, 2025: 0, 2024: 7 });
    expect(r.calendarsByYear[2024]).toEqual([{ date: "2024-10-01", count: 7 }]);
  });

  it("shows pinned repositories in order, even ones owned by others", () => {
    expect(r.reposArePinned).toBe(true);
    expect(r.repos.map((x) => x.fullName)).toEqual(["tester/app", "someorg/lib"]);
    expect(r.repos[0]).toMatchObject({ stars: 5, language: "JavaScript" });
    expect(r.repos[1]).toMatchObject({ url: "https://github.com/someorg/lib", stars: null });
  });

  it("falls back to recently pushed repositories of their own without pins", () => {
    const plain = summarizeGitHub({ ...input, profile: {} }, NOW);
    expect(plain.reposArePinned).toBe(false);
    expect(plain.repos.map((x) => x.name)).toEqual(["app", "tool", "notes"]);
  });

  it("sums pull requests and lists repositories contributed to outside the user's own", () => {
    expect(r.collaboration).toEqual({ commits: 190, pullRequests: 4, merged: 3, issues: 11, reviews: 2 });
    expect(r.contributedTo).toEqual([
      { repo: "someorg/lib", url: "https://github.com/someorg/lib", prs: 2, merged: 1, lastAt: "2026-11-05T19:05:48Z" },
      { repo: "other/site", url: "https://github.com/other/site", prs: 1, merged: 1, lastAt: "2026-04-03T05:50:09Z" },
    ]);
  });

  it("leaves merged unknown when not every pull request was fetched, and handles a bare account", () => {
    const many = summarizeGitHub({ ...input, search: { ...input.search, prs: { total: 250, items: input.search.prs.items } } }, NOW);
    expect(many.collaboration.merged).toBeNull();

    const bare = summarizeGitHub({ user: { login: "newbie" } }, NOW);
    expect(bare).toMatchObject({ ownRepos: 0, totalContributions: 0, activeYears: [], repos: [], achievements: [], contributedTo: [] });
    expect(bare.collaboration).toEqual({ commits: null, pullRequests: null, merged: null, issues: null, reviews: null });
  });
});
