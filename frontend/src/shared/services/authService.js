import { ApiError, apiRequest, clearToken, getStoredToken, saveToken } from "./apiClient.js";

export async function loginUser(email, password) {
  const data = await apiRequest("/api/auth/login", { method: "POST", body: { email, password } });
  saveToken(data.token);
  return data;
}

export async function registerUser({ name, email, password, university, degree, gradYear }) {
  const data = await apiRequest("/api/auth/register", {
    method: "POST",
    body: { name, email, password, university, degree, gradYear },
  });
  saveToken(data.token);
  return data;
}

// Returns { user } for a valid session, { user: null } when signed out or the token was rejected,
// and { user: null, error } when the server or database could not be reached.
export async function checkSession() {
  if (!getStoredToken()) return { user: null };
  try {
    const data = await apiRequest("/api/auth/me", { auth: true });
    return { user: data.user };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
      clearToken();
      return { user: null };
    }
    return { user: null, error: err };
  }
}

export async function logoutUser() {
  const token = getStoredToken();
  clearToken();
  if (!token) return;
  try {
    await fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  } catch (error) {
    console.warn("The server logout request failed after the token was cleared:", error);
  }
}

export async function updateProfileRemote(updates) {
  const data = await apiRequest("/api/user/profile", { method: "PUT", body: updates, auth: true });
  return data.user;
}

export async function fetchHealth() {
  return apiRequest("/api/health", { timeout: 6000 });
}
