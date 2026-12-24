import mongoose from "mongoose";

// The latest AI result for each user and feature; a new one replaces it.
const aiInsightSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  feature: { type: String, required: true },
  // Identifies the stats the result was written from, so unchanged stats don't cost another call.
  inputHash: { type: String, required: true },
  result: { type: mongoose.Schema.Types.Mixed, required: true },
  generatedAt: { type: Date, required: true },
});

aiInsightSchema.index({ userId: 1, feature: 1 }, { unique: true });

export const AiInsight = mongoose.models.AiInsight || mongoose.model("AiInsight", aiInsightSchema);
