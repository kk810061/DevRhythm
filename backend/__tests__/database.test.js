import { afterAll, beforeAll, describe, expect, it } from "vitest";

// An invalid URI makes MongoDB fail fast, so this runs the API with no database.
process.env.MONGODB_URI = "invalid-uri-for-tests";
const { default: app } = await import("../src/app.js");

let server;
let baseUrl;

async function call(path, { method = "GET", body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => server.close());

describe("API without a database", () => {
  it("reports the database as disconnected in the health check", async () => {
    const { status, data } = await call("/api/health");
    expect(status).toBe(200);
    expect(data.database).toBe(false);
    expect(data.db).toBe("disconnected");
  });

  it("returns 503 DB_UNAVAILABLE for sign-up, sign-in and opportunities instead of using local data", async () => {
    const attempts = [
      call("/api/auth/register", { method: "POST", body: { name: "Test", email: "a@test.dev", password: "longpassword1" } }),
      call("/api/auth/login", { method: "POST", body: { email: "a@test.dev", password: "longpassword1" } }),
      call("/api/opportunities"),
    ];
    for (const { status, data } of await Promise.all(attempts)) {
      expect(status).toBe(503);
      expect(data.code).toBe("DB_UNAVAILABLE");
    }
  });

  it("still asks for a login before reporting the database on protected routes", async () => {
    expect((await call("/api/applications")).status).toBe(401);
  });
});
