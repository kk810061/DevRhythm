import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

// In-memory models and fake AI providers: no database and no real AI calls.
const h = vi.hoisted(() => {
  process.env.GEMINI_API_KEY = "gemini-key";
  process.env.GROQ_API_KEY = "groq-key";
  process.env.AI_USER_DAILY_LIMIT = "2";
  process.env.AI_SITE_DAILY_LIMIT = "3";
  return { users: {}, insights: new Map(), usage: new Map(), ask: null, load: null };
});

vi.mock("../src/config/db.js", () => ({ getMongoStatus: () => true, connectDB: async () => true }));
vi.mock("../src/models/User.js", () => ({ User: { findById: async (id) => h.users[id] || null } }));
vi.mock("../src/models/AiInsight.js", () => ({
  AiInsight: {
    findOne: async ({ userId }) => h.insights.get(userId) || null,
    findOneAndUpdate: async ({ userId }, { $set }) => {
      h.insights.set(userId, { ...$set });
      return h.insights.get(userId);
    },
  },
}));
vi.mock("../src/models/AiUsage.js", () => ({
  AiUsage: {
    findOneAndUpdate: async ({ _id }, { $inc }) => {
      h.usage.set(_id, (h.usage.get(_id) || 0) + $inc.count);
      return { count: h.usage.get(_id) };
    },
  },
}));
vi.mock("../src/services/platformDetailsService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  DETAIL_LOADERS: { github: (...args) => h.load(...args) },
}));

// Requests to the two providers go to h.ask("gemini" | "groq", init); the rest reach the test server.
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", async (url, init) => {
  if (String(url).startsWith("https://generativelanguage.googleapis.com/")) return h.ask("gemini", init);
  if (String(url).startsWith("https://api.groq.com/")) return h.ask("groq", init);
  return realFetch(url, init);
});

const { default: app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

const written = {
  headline: "A steady week",
  summary: "You kept going.",
  points: [1, 2, 3, 4].map((n) => ({ kind: "next", title: `Point ${n}`, detail: "Detail" })),
};
const answer = (content) => Response.json({ choices: [{ message: { content } }] });
const fails = (status) => new Response("secret provider detail", { status });
const askedProviders = () => h.ask.mock.calls.map(([name]) => name);
const github = (count) => ({ success: true, calendar: [{ date: new Date().toISOString().slice(0, 10), count }] });

let server;
let baseUrl;

async function call(method, userId) {
  const res = await fetch(`${baseUrl}/api/ai/insights`, {
    method,
    headers: userId ? { Authorization: `Bearer ${jwt.sign({ id: userId }, JWT_SECRET)}` } : {},
  });
  return { status: res.status, data: await res.json() };
}

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  h.insights.clear();
  h.usage.clear();
  h.users = Object.fromEntries(["a", "b"].map((id) => [id, { _id: id, platformHandles: { github: "octo" } }]));
  h.users.empty = { _id: "empty", platformHandles: {} };
  let n = 0;
  h.load = vi.fn(async () => github(++n)); // new stats every time
  h.ask = vi.fn(async () => answer(JSON.stringify(written)));
});

describe("AI insights", () => {
  it("requires a login", async () => {
    expect((await call("GET")).status).toBe(401);
    expect((await call("POST")).status).toBe(401);
  });

  it("writes a summary, saves it, and reads it back without another AI call", async () => {
    expect((await call("GET", "a")).data).toMatchObject({ configured: true, insight: null });
    const { status, data } = await call("POST", "a");
    expect(status).toBe(200);
    expect(data.insight).toMatchObject({ headline: "A steady week", totals: { contributions: 1 } });
    expect(data.insight.points).toHaveLength(3);
    expect((await call("GET", "a")).data.insight).toEqual(data.insight);
    expect(h.ask).toHaveBeenCalledTimes(1);
  });

  it("reuses the summary when the stats haven't changed", async () => {
    h.load = async () => github(5);
    await call("POST", "a");
    expect((await call("POST", "a")).data.unchanged).toBe(true);
    expect(h.ask).toHaveBeenCalledTimes(1);
  });

  it("stops at the per-user limit, then at the site limit", async () => {
    await call("POST", "a");
    await call("POST", "a");
    const third = await call("POST", "a");
    expect(third.status).toBe(429);
    expect(third.data.error).toMatch(/today's AI summaries/);
    expect((await call("POST", "b")).status).toBe(200);
    const overSite = await call("POST", "b");
    expect(overSite.status).toBe(429);
    expect(overSite.data.error).toMatch(/reached its limit/);
    expect(h.ask).toHaveBeenCalledTimes(3);
  });

  it("gives the allowance back and keeps the old summary when the AI fails", async () => {
    await call("POST", "a");
    h.ask = vi.fn(async () => fails(500));
    const failed = await call("POST", "a");
    expect(failed.status).toBe(502);
    expect(failed.data.error).not.toMatch(/secret/);
    expect([...h.usage.values()]).toEqual([1, 1]);
    expect((await call("GET", "a")).data.insight.headline).toBe("A steady week");
  });

  it("asks Groq first, with its own key and only the stats", async () => {
    await call("POST", "a");
    expect(askedProviders()).toEqual(["groq"]);
    const [, init] = h.ask.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer groq-key");
    expect(init.body).not.toContain("octo");
    const { schema } = JSON.parse(init.body).response_format.json_schema;
    expect(schema).toMatchObject({ additionalProperties: false, required: ["headline", "summary", "points"] });
  });

  it("falls back to Gemini and counts it as one summary", async () => {
    h.ask = vi.fn(async (name) => (name === "groq" ? fails(429) : answer(JSON.stringify(written))));
    expect((await call("POST", "a")).status).toBe(200);
    expect(askedProviders()).toEqual(["groq", "gemini"]);
    expect(h.ask.mock.calls[1][1].headers.Authorization).toBe("Bearer gemini-key");
    expect([...h.usage.values()]).toEqual([1, 1]);
  });

  it("says why when both providers are rate limited or too slow", async () => {
    h.ask = async () => fails(429);
    expect((await call("POST", "a")).status).toBe(503);
    h.ask = async () => { throw new DOMException("timed out", "TimeoutError"); };
    expect((await call("POST", "a")).status).toBe(504);
  });

  it("rejects an empty, cut-off or wrongly shaped answer", async () => {
    for (const content of [null, JSON.stringify(written).slice(0, 60), '{"headline":"Only this"}']) {
      h.ask = async () => answer(content);
      expect((await call("POST", "a")).status).toBe(502);
    }
  });

  it("doesn't call the AI without a platform or when none can be reached", async () => {
    expect((await call("POST", "empty")).status).toBe(400);
    h.load = async () => { throw new Error("down"); };
    expect((await call("POST", "a")).status).toBe(502);
    expect(h.ask).not.toHaveBeenCalled();
  });
});
