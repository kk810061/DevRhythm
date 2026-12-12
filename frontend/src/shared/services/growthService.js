import { apiRequest } from "./apiClient.js";

export async function submitGrowthLog({ platform, problemsSolved, notes, dailyChallenge = false }) {
  return apiRequest("/api/growth/log", {
    method: "POST",
    auth: true,
    body: { platform, problemsSolved, notes, dailyChallenge },
  });
}

export async function fetchGrowthLogs() {
  const data = await apiRequest("/api/growth/logs", { auth: true });
  return Array.isArray(data.logs) ? data.logs : [];
}

export async function updateDailyGoal(dailyGoal) {
  const data = await apiRequest("/api/growth/settings", { method: "PATCH", auth: true, body: { dailyGoal } });
  return data.growth;
}

export async function addCalendarEventRemote(event) {
  return apiRequest("/api/user/calendar/events", { method: "POST", auth: true, body: event });
}

export async function toggleReminderRemote(id) {
  const data = await apiRequest(`/api/user/calendar/reminders/${encodeURIComponent(id)}`, { method: "PUT", auth: true });
  return data.calendar;
}
