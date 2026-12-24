import mongoose from "mongoose";

// Counts AI summaries per day. `_id` is "<user id or 'site'>:<YYYY-MM-DD>".
const aiUsageSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, expires: 0 },
});

export const AiUsage = mongoose.models.AiUsage || mongoose.model("AiUsage", aiUsageSchema);
