import { apiRequest } from "./apiClient.js";

export async function fetchLiveContests({ force = false } = {}) {
  const data = await apiRequest(`/api/contests?force=${force}`, { timeout: 15000 });
  return Array.isArray(data.contests) ? data.contests : [];
}
