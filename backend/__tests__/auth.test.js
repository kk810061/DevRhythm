import { describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../src/config/env.js";

describe("Backend Auth & Credential Storage", () => {
  it("hashes password with bcrypt and verifies correctly", async () => {
    const rawPassword = "studentSecretPassword123";
    const hash = await bcrypt.hash(rawPassword, 10);

    expect(hash).not.toEqual(rawPassword);
    const isValid = await bcrypt.compare(rawPassword, hash);
    expect(isValid).toBe(true);

    const isWrong = await bcrypt.compare("wrongpassword", hash);
    expect(isWrong).toBe(false);
  });

  it("signs and verifies JWT authentication token", () => {
    const payload = { id: "user-123", email: "student@university.edu" };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });

    expect(token).toBeTruthy();
    const decoded = jwt.verify(token, JWT_SECRET);
    expect(decoded.id).toBe("user-123");
    expect(decoded.email).toBe("student@university.edu");
  });
});
