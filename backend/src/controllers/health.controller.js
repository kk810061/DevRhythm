import { getMongoStatus } from "../config/db.js";

export function healthCheck(_req, res) {
  const database = getMongoStatus();
  res.json({
    status: "online",
    database,
    db: database ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
}
