// Shared bits for calls to api.github.com.
//
// Without a token GitHub allows 60 requests an hour per IP address; with GITHUB_TOKEN set
// (any personal access token, no scopes needed for public data) it allows 5,000.

export function githubApiHeaders() {
  const token = (process.env.GITHUB_TOKEN || "").trim();
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "DevRhythm/1.0 (Developer Stats Dashboard)",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/** True when GitHub refused the request because the hourly allowance is used up. */
export function isGitHubRateLimited(res) {
  if (!res) return false;
  if (res.status === 429) return true;
  return res.status === 403 && res.headers?.get?.("x-ratelimit-remaining") === "0";
}

/** Says when the allowance comes back, read from the response's reset time. */
export function gitHubRateLimitMessage(res, now = Date.now()) {
  const resetSeconds = Number(res?.headers?.get?.("x-ratelimit-reset"));
  const retryAfter = Number(res?.headers?.get?.("retry-after"));
  let minutes = null;
  if (Number.isFinite(resetSeconds) && resetSeconds > 0) minutes = Math.ceil((resetSeconds * 1000 - now) / 60000);
  else if (Number.isFinite(retryAfter) && retryAfter > 0) minutes = Math.ceil(retryAfter / 60);

  const when = minutes == null
    ? "Try again later."
    : minutes <= 1
      ? "Try again in a minute."
      : `Try again in ${minutes} minutes.`;
  return `GitHub's hourly request limit has been reached. ${when}`;
}
