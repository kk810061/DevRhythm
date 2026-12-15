import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";
import { User } from "../models/User.js";
import { sanitizeUser } from "../utils/sanitize.js";

export async function register(req, res) {
  try {
    const { name, email, password, university, degree, gradYear } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({ error: "Name, email, and password are required." });
    }

    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Password must be 8 to 128 characters long." });
    }

    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) {
      return res.status(400).json({ error: "Name must be 2 to 80 characters long." });
    }

    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const optionalText = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    let newUser;
    try {
      newUser = await User.create({
        name: String(name).trim(),
        email: normalizedEmail,
        password: hashedPassword,
        // Every new account starts with one of the 14 built-in cartoon avatars.
        profileImage: `avatar:${1 + Math.floor(Math.random() * 14)}`,
        university: optionalText(university, 120),
        degree: optionalText(degree, 120),
        gradYear: /^\d{4}$/.test(String(gradYear ?? "")) ? String(gradYear) : "",
      });
    } catch (dbErr) {
      if (dbErr.code === 11000) {
        return res.status(409).json({ error: "An account with this email already exists." });
      }
      throw dbErr;
    }

    const token = jwt.sign({ id: newUser._id, email: newUser.email }, JWT_SECRET, {
      expiresIn: "7d",
    });

    return res.status(201).json({
      message: "Registration successful!",
      token,
      user: sanitizeUser(newUser),
    });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ error: "Registration failed. Please try again." });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const user = await User.findOne({ email: normalizedEmail });

    if (!user || !user.password) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const isMatch = await bcrypt.compare(String(password), user.password).catch(() => false);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, {
      expiresIn: "7d",
    });

    return res.json({
      message: "Login successful!",
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
}

export async function me(req, res) {
  try {
    const user = await User.findById(req.user.id).catch((error) => (error.name === "CastError" ? null : Promise.reject(error)));

    if (!user) {
      return res.status(404).json({ error: "User session not found." });
    }

    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error("Auth me error:", err);
    res.status(500).json({ error: "Failed to verify session." });
  }
}

export function logout(_req, res) {
  res.json({ message: "Logged out successfully." });
}
