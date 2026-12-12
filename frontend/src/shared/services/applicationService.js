import { apiRequest } from "./apiClient.js";

export async function fetchApplications() {
  const data = await apiRequest("/api/applications", { auth: true });
  return data.applications || [];
}

export async function createRemoteApplication(appData) {
  const data = await apiRequest("/api/applications", { method: "POST", auth: true, body: appData });
  return data.application;
}

export async function updateRemoteApplication(id, updates) {
  const data = await apiRequest(`/api/applications/${encodeURIComponent(id)}`, { method: "PATCH", auth: true, body: updates });
  return data.application;
}

export async function deleteRemoteApplication(id) {
  await apiRequest(`/api/applications/${encodeURIComponent(id)}`, { method: "DELETE", auth: true });
}
