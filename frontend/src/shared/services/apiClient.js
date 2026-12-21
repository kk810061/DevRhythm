const API_BASE = import.meta.env.VITE_API_URL || "";

export const TOKEN_STORAGE_KEY = "devrhythm_auth_token";
// The signed-in account as the server last returned it, so a reload can show it at once
// instead of looking signed out until the server answers.
export const USER_STORAGE_KEY = "devrhythm_session_user";
export const OFFLINE_MESSAGE = "Can't reach the server. Check that the backend is running and try again.";

// The browser keeps the sign-in token and a copy of the signed-in account; both go on sign-out.
export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function saveToken(token) {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch (err) {
    console.error("Failed to save the sign-in token:", err);
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch (err) {
    console.error("Failed to clear the sign-in token:", err);
  }
}

// Returns the saved account, but only while a token is saved alongside it.
export function getStoredUser() {
  if (!getStoredToken()) return null;
  try {
    const user = JSON.parse(localStorage.getItem(USER_STORAGE_KEY) || "null");
    return user && typeof user === "object" && user._id ? user : null;
  } catch {
    return null;
  }
}

export function saveStoredUser(user) {
  if (!user || !getStoredToken()) return;
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Storage full or blocked: a reload then waits for the server, as before.
  }
}

// Removes data (including the old sign-in token) that earlier versions cached under a legacy prefix.
export function clearLegacyBrowserData() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("opportunity_os_")) {
        localStorage.removeItem(key);
      }
    }
  } catch (err) {
    console.warn("Could not clear old browser data:", err);
  }
}

const connectionListeners = new Set();

// Lets the app react when any request finds the server or database unavailable.
export function onConnectionIssue(listener) {
  connectionListeners.add(listener);
  return () => connectionListeners.delete(listener);
}

function reportConnectionIssue(kind) {
  for (const listener of connectionListeners) listener(kind);
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = "" } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

// Sends a JSON request to the backend. Resolves with the response body, or throws an ApiError
// whose message is safe to show to the user.
export async function apiRequest(path, { method = "GET", body, auth = false, timeout = 10000 } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getStoredToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined,
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      throw new ApiError("The server took too long to respond. Please try again.", { code: "TIMEOUT" });
    }
    reportConnectionIssue("offline");
    throw new ApiError(OFFLINE_MESSAGE, { code: "OFFLINE" });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  // A dev proxy with no backend behind it answers with a 5xx and no JSON body.
  if (!data && response.status >= 500) {
    reportConnectionIssue("offline");
    throw new ApiError(OFFLINE_MESSAGE, { status: response.status, code: "OFFLINE" });
  }

  if (!response.ok || data?.success === false) {
    const code = data?.code || "";
    if (code === "DB_UNAVAILABLE") reportConnectionIssue("database");
    throw new ApiError(data?.error || `Request failed (status ${response.status}).`, { status: response.status, code });
  }

  return data ?? {};
}
