import { api, refreshAccessToken } from "./apiClient.js";
import * as tokens from "./tokenStore.js";

// Session

export async function login(username, password) {
  const data = await api.post(
    "/auth/token/",
    { username, password },
    { auth: false },
  );

  tokens.setTokens({ access: data.access, refresh: data.refresh });

  return api.get("/auth/me/");
}

export function register(username, email, password) {
  const payload = { username, password };

  if (email) payload.email = email;

  return api.post("/auth/register/", payload, { auth: false });
}

export function fetchMe() {
  return api.get("/auth/me/");
}

/** Brings back the session after a page reload. Returns the user or null. */
export async function restoreSession() {
  if (!tokens.getRefreshToken()) return null;

  if (!(await refreshAccessToken())) {
    tokens.clearTokens();
    return null;
  }

  return fetchMe();
}

export async function logout() {
  const refresh = tokens.getRefreshToken();

  try {
    if (refresh && tokens.getAccessToken()) {
      await api.post("/auth/logout/", { refresh });
    }
  } catch {
    // Even if the server cannot be reached the local session must end.
  } finally {
    tokens.clearTokens();
  }
}

// Repositories

export function analyzeRepository(repositoryUrl, signal) {
  return api.post("/analyze/", { repository_url: repositoryUrl }, { signal });
}

export function compareRepositories(repositoryUrls, signal) {
  return api.post("/compare/", { repository_urls: repositoryUrls }, { signal });
}

export function listRepositories({ limit, offset }, signal) {
  return api.get("/repositories/", { params: { limit, offset }, signal });
}

export function getRepository(id, { limit = 1, offset = 0 } = {}, signal) {
  return api.get(`/repositories/${encodeURIComponent(id)}/`, {
    params: { limit, offset },
    signal,
  });
}

export function getHistory(id, { limit, offset }, signal) {
  return api.get(`/repositories/${encodeURIComponent(id)}/history/`, {
    params: { limit, offset },
    signal,
  });
}
