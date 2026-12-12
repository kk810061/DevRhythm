import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
    },
    profileImage: {
      type: String,
      default: "",
      maxlength: 240_000,
    },
    university: { type: String, default: "" },
    degree: { type: String, default: "" },
    gradYear: { type: String, default: "" },
    targetRoles: { type: [String], default: [] },
    skills: { type: [String], default: [] },
    resumeSummary: { type: String, default: "" },
    platformHandles: {
      leetcode: { type: String, default: "" },
      codeforces: { type: String, default: "" },
      codechef: { type: String, default: "" },
      geeksforgeeks: { type: String, default: "" },
      gfg: { type: String, default: "" },
      github: { type: String, default: "" },
    },
    growth: {
      dailyGoal: { type: Number, default: 2, min: 1, max: 100 },
      currentStreak: { type: Number, default: 0, min: 0 },
      longestStreak: { type: Number, default: 0, min: 0 },
      lastActiveDate: { type: String, default: null },
      todayDate: { type: String, default: null },
      todayCompletedCount: { type: Number, default: 0, min: 0 },
      dailyChallengeDate: { type: String, default: null },
    },
    calendar: {
      events: {
        type: [
          new mongoose.Schema(
            {
              id: { type: String, required: true },
              title: { type: String, required: true, maxlength: 160 },
              organizer: { type: String, default: "", maxlength: 120 },
              type: { type: String, default: "", maxlength: 40 },
              date: { type: String, required: true },
              time: { type: String, default: "", maxlength: 40 },
              link: { type: String, default: "", maxlength: 500 },
              description: { type: String, default: "", maxlength: 1000 },
            },
            { _id: false },
          ),
        ],
        default: [],
      },
      reminderIds: { type: [String], default: [] },
    },
  },
  {
    timestamps: true,
  },
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);
