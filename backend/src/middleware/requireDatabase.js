import { getMongoStatus } from "../config/db.js";

export const DB_UNAVAILABLE_MESSAGE = "The database is not connected. Please try again later.";

// Routes that read or write user data fail fast with a clear error when MongoDB is down.
export function requireDatabase(_req, res, next) {
  if (!getMongoStatus()) {
    return res.status(503).json({ success: false, code: "DB_UNAVAILABLE", error: DB_UNAVAILABLE_MESSAGE });
  }
  return next();
}
