import { afterEach, describe, expect, it, vi } from "vitest";
import { gitHubRateLimitMessage, githubApiHeaders, isGitHubRateLimited } from "../src/services/githubApi.js";
import { getGitHubProfile } from "../src/services/githubService.js";
import { getGitHubDetails } from "../src/services/platformDetailsService.js";

const NOW = Date.parse("2026-12-20T00:00:00Z");

function response(status, { body = {}, headers = {}, text = "" } = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(headers),
    json: async () => body,
    text: async () => text,
  };
}

const limited = () => response(403, {
  headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(NOW / 1000 + 23 * 60) },
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("GitHub rate limit helpers", () => {
  it("only treats a used-up allowance as a rate limit", () => {
    expect(isGitHubRateLimited(limited())).toBe(true);
    expect(isGitHubRateLimited(response(429))).toBe(true);
    expect(isGitHubRateLimited(response(403, { headers: { "x-ratelimit-remaining": "12" } }))).toBe(false);
    expect(isGitHubRateLimited(response(404))).toBe(false);
  });

  it("says how long until the allowance comes back", () => {
    expect(gitHubRateLimitMessage(limited(), NOW)).toBe("GitHub's hourly request limit has been reached. Try again in 23 minutes.");
    expect(gitHubRateLimitMessage(response(429, { headers: { "retry-after": "30" } }), NOW)).toMatch(/in a minute\.$/);
    expect(gitHubRateLimitMessage(response(403), NOW)).toMatch(/Try again later\.$/);
  });

  it("sends GITHUB_TOKEN when it is set", () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    expect(githubApiHeaders().Authorization).toBeUndefined();
    vi.stubEnv("GITHUB_TOKEN", " test-token ");
    expect(githubApiHeaders().Authorization).toBe("Bearer test-token");
  });
});

describe("when GitHub is rate limited", () => {
  it("the details loader reports the limit and when it lifts", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.stubGlobal("fetch", vi.fn(async () => limited()));
    const result = await getGitHubDetails("limited-user-a", { forceRefresh: true });
    expect(result).toMatchObject({ success: false, rateLimited: true });
    expect(result.error).toContain("23 minutes");
  });

  it("the profile sync keeps the last good result", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (String(url).includes("/events/")) return response(200, { body: [] });
      if (String(url).includes("api.github.com/users/")) return response(200, { body: { login: "cached-user", public_repos: 4, followers: 2 } });
      return response(200, { text: "" });
    }));
    const first = await getGitHubProfile("cached-user", { forceRefresh: true });
    expect(first).toMatchObject({ success: true, repos: 4 });

    vi.stubGlobal("fetch", vi.fn(async () => limited()));
    const second = await getGitHubProfile("cached-user", { forceRefresh: true });
    expect(second).toMatchObject({ success: true, repos: 4, stale: true });
    expect(second.warning).toContain("23 minutes");
  });
});
