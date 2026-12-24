import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const PORT = process.env.PORT || 5000;
export const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/devrhythm";
export const NODE_ENV = process.env.NODE_ENV || "development";
if (!process.env.JWT_SECRET && NODE_ENV === "production") {
  throw new Error("JWT_SECRET must be set in production.");
}
export const JWT_SECRET = process.env.JWT_SECRET || "local-dev-only-secret";
export const CLIENT_ORIGINS = process.env.CLIENT_ORIGINS || "";

const positiveInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return n > 0 ? n : fallback;
};

// AI Coach. Without a key it still opens and says AI isn't set up.
export const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();
export const GEMINI_MODEL = (process.env.GEMINI_MODEL || "").trim() || "gemini-3.8-flash";
export const GROQ_API_KEY = (process.env.GROQ_API_KEY || "").trim();
export const GROQ_MODEL = (process.env.GROQ_MODEL || "").trim() || "openai/gpt-oss-120b";
// AI summaries allowed per UTC day: for one account, and for the whole site.
export const AI_USER_DAILY_LIMIT = positiveInt(process.env.AI_USER_DAILY_LIMIT, 3);
export const AI_SITE_DAILY_LIMIT = positiveInt(process.env.AI_SITE_DAILY_LIMIT, 100);
