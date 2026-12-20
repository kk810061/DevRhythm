import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// MongoDB is replaced by in-memory fakes of the models, so these tests run without a database.
vi.mock("../src/config/db.js", () => ({ getMongoStatus: () => true, connectDB: async () => true }));
vi.mock("../src/models/User.js", async (importOriginal) => {
  const { fakeModel } = await import("./helpers/fakeModels.js");
  return { User: fakeModel((await importOriginal()).User) };
});
vi.mock("../src/models/GrowthLog.js", async (importOriginal) => {
  const { fakeModel } = await import("./helpers/fakeModels.js");
  return { GrowthLog: fakeModel((await importOriginal()).GrowthLog) };
});

const { default: app } = await import("../src/app.js");

let server;
let baseUrl;
let token;

async function call(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const { data } = await call("/api/auth/register", {
    method: "POST",
    auth: false,
    body: { name: "Profile Tester", email: `profile-${Date.now()}@test.dev`, password: "longpassword1" },
  });
  token = data.token;
});

afterAll(() => server.close());

describe("Profile update validation", () => {
  it("requires a login", async () => {
    const res = await call("/api/user/profile", { method: "PUT", auth: false, body: { name: "X" } });
    expect(res.status).toBe(401);
  });

  it("saves valid fields and ignores unknown ones", async () => {
    const res = await call("/api/user/profile", {
      method: "PUT",
      body: { name: "  New Name  ", gradYear: "2027", isAdmin: true, platformHandles: { leetcode: "my_handle" } },
    });
    expect(res.status).toBe(200);
    expect(res.data.user.name).toBe("New Name");
    expect(res.data.user.platformHandles.leetcode).toBe("my_handle");
    expect(res.data.user.isAdmin).toBe(undefined);
    expect(res.data.user.password).toBe(undefined);
  });

  it("starts with a built-in avatar and can switch to another", async () => {
    const me = await call("/api/auth/me");
    expect(me.data.user.profileImage).toMatch(/^avatar:(?:1[0-4]|[1-9])$/);
    const res = await call("/api/user/profile", { method: "PUT", body: { profileImage: "avatar:14" } });
    expect(res.status).toBe(200);
    expect(res.data.user.profileImage).toBe("avatar:14");
  });

  it("rejects bad email, year, handle, image and oversized lists", async () => {
    const bad = [
      { email: "not-an-email" },
      { gradYear: "20x7" },
      { name: "x".repeat(81) },
      { platformHandles: { github: "bad handle!" } },
      { profileImage: "data:image/gif;base64,AAAA" },
      { profileImage: "avatar:15" },
      { skills: Array.from({ length: 31 }, (_, i) => `skill-${i}`) },
    ];
    for (const body of bad) {
      const res = await call("/api/user/profile", { method: "PUT", body });
      expect(res.status).toBe(400);
    }
  });
});

describe("Growth log validation", () => {
  it("accepts a normal log and rejects out-of-range input", async () => {
    const ok = await call("/api/growth/log", { method: "POST", body: { platform: "LeetCode", problemsSolved: 3 } });
    expect(ok.status).toBe(201);

    const tooMany = await call("/api/growth/log", { method: "POST", body: { platform: "LeetCode", problemsSolved: 500 } });
    expect(tooMany.status).toBe(400);

    const badPlatform = await call("/api/growth/log", { method: "POST", body: { platform: "MySpace", problemsSolved: 1 } });
    expect(badPlatform.status).toBe(400);
  });
});

describe("Platform handle validation", () => {
  it("rejects a malformed handle before calling the provider", async () => {
    const res = await call(`/api/platforms/leetcode/${encodeURIComponent("bad handle<script>")}`, { auth: false });
    expect(res.status).toBe(400);
  });
});

describe("Stored growth and calendar data", () => {
  it("updates the streak when activity is logged and keeps the daily goal", async () => {
    const goal = await call("/api/growth/settings", { method: "PATCH", body: { dailyGoal: 4 } });
    expect(goal.status).toBe(200);
    expect(goal.data.growth.dailyGoal).toBe(4);
    expect((await call("/api/growth/settings", { method: "PATCH", body: { dailyGoal: 0 } })).status).toBe(400);

    const log = await call("/api/growth/log", { method: "POST", body: { platform: "Codeforces", problemsSolved: 2, dailyChallenge: true } });
    expect(log.status).toBe(201);
    expect(log.data.growth.currentStreak).toBeGreaterThanOrEqual(1);
    expect(log.data.growth.dailyChallengeCompleted).toBe(true);

    const again = await call("/api/growth/log", { method: "POST", body: { platform: "LeetCode", problemsSolved: 1, dailyChallenge: true } });
    expect(again.status).toBe(409);

    const logs = await call("/api/growth/logs");
    expect(logs.data.logs.length).toBeGreaterThanOrEqual(2);
  });

  it("saves custom calendar events and toggles reminders", async () => {
    const bad = await call("/api/user/calendar/events", { method: "POST", body: { title: "Hackathon" } });
    expect(bad.status).toBe(400);

    const added = await call("/api/user/calendar/events", { method: "POST", body: { title: "Hackathon", date: "2026-12-20", link: "https://example.com" } });
    expect(added.status).toBe(201);
    const id = added.data.event.id;
    expect(added.data.calendar.reminderIds).toContain(id);

    const toggled = await call(`/api/user/calendar/reminders/${id}`, { method: "PUT" });
    expect(toggled.data.calendar.reminderIds).not.toContain(id);
  });
});
