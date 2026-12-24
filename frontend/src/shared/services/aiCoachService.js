import { apiRequest } from "./apiClient.js";

// The saved summary, if there is one: { configured, insight }. Costs nothing to call.
export async function fetchWeekInsight() {
  return apiRequest("/api/ai/insights", { auth: true });
}

// Asks the AI for a new summary. The server gathers fresh stats first, so this can take a while.
export async function createWeekInsight() {
  return apiRequest("/api/ai/insights", { method: "POST", auth: true, timeout: 60000 });
}
