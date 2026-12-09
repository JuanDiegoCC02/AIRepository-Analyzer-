import { API_BASE_URL } from "./config.js";
import * as tokens from "./tokenStore.js";

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_MESSAGE_LENGTH = 300;

export class ApiError extends Error {
  constructor({ status = 0, code = "error", message, fields = {}, retryAfter = null, details = {} }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.retryAfter = retryAfter;
    this.details = details;
  }
}

let refreshPromise = null;
let sessionExpiredHandler = () => {};

export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = typeof handler === "function" ? handler : () => {};
}

// ---------------------------------------------------------------------------
// Reading errors
// ---------------------------------------------------------------------------

function clip(text) {
  return String(text).slice(0, MAX_MESSAGE_LENGTH);
}

// Turns any DRF error value into a flat list of strings.
function collectMessages(value) {
  if (typeof value === "string") return [clip(value)];
  if (Array.isArray(value)) return value.flatMap(collectMessages);
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(collectMessages);
  }
  return [];
}

function parseRetryAfter(response, body) {
  const header = Number.parseInt(response.headers.get("Retry-After") ?? "", 10);

  if (Number.isInteger(header) && header > 0) return header;

  const fromBody = body?.error?.retry_after_seconds;

  return Number.isInteger(fromBody) && fromBody > 0 ? fromBody : null;
}

const DEFAULT_MESSAGES = {
  400: "Los datos enviados no son válidos.",
  401: "Credenciales inválidas o sesión vencida.",
  403: "No tienes permiso para hacer esto.",
  404: "No se encontró lo que buscabas.",
  429: "Hiciste demasiadas peticiones. Espera un momento.",
  502: "GitHub no respondió correctamente. Inténtalo de nuevo.",
  503: "El servicio está limitado temporalmente. Inténtalo más tarde.",
};

export function toApiError(response, body) {
  const status = response.status;
  const retryAfter = parseRetryAfter(response, body);
  const error = body && typeof body === "object" ? body.error : null;

  // Errors of this API: { "error": { "code", "message", ... } }
  if (error && typeof error === "object") {
    const details = {};

    if (typeof error.repository_url === "string") {
      details.repositoryUrl = error.repository_url;
    }

    return new ApiError({
      status,
      code: typeof error.code === "string" ? error.code : "error",
      message: clip(error.message ?? DEFAULT_MESSAGES[status] ?? "Ocurrió un error."),
      retryAfter,
      details,
    });
  }

  // { "detail": "..." } (login failures, throttling, permissions)
  if (body && typeof body.detail === "string") {
    return new ApiError({
      status,
      code: status === 429 ? "throttled" : "error",
      message: status === 401 ? DEFAULT_MESSAGES[401] : clip(body.detail),
      retryAfter,
    });
  }

  // Validation errors: { "field": ["message"], ... }
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const fields = {};

    for (const [name, value] of Object.entries(body)) {
      const messages = collectMessages(value);

      if (messages.length > 0) fields[name] = messages;
    }

    const all = Object.values(fields).flat();

    return new ApiError({
      status,
      code: "validation_error",
      message: all[0] ?? DEFAULT_MESSAGES[status] ?? "Ocurrió un error.",
      fields,
      retryAfter,
    });
  }

  return new ApiError({
    status,
    code: "error",
    message: DEFAULT_MESSAGES[status] ?? "Ocurrió un error inesperado.",
    retryAfter,
  });
}

// ---------------------------------------------------------------------------
// Sending requests
// ---------------------------------------------------------------------------

function buildUrl(path, params) {
  // Only paths of this API are allowed: the token is never sent anywhere else.
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
    throw new ApiError({ code: "invalid_path", message: "Ruta de API inválida." });
  }

  const url = new URL(`${API_BASE_URL}${path}`);

  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }

  return url.toString();
}

async function send(path, { method = "GET", body, params, auth = true, signal, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const headers = { Accept: "application/json" };
  const accessToken = tokens.getAccessToken();

  if (auth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const init = { method, headers };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  init.signal = controller.signal;

  try {
    return await fetch(buildUrl(path, params), init);
  } catch (error) {
    if (error instanceof ApiError) throw error;

    if (error?.name === "AbortError") {
      throw new ApiError({
        code: timedOut ? "timeout" : "aborted",
        message: timedOut
          ? "La petición tardó demasiado. Inténtalo de nuevo."
          : "Petición cancelada.",
      });
    }

    throw new ApiError({
      code: "network",
      message: "No se pudo conectar con el servidor. Revisa tu conexión y que el backend esté encendido.",
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readBody(response) {
  if (response.status === 204) return null;

  try {
    return await response.json();
  } catch {
    return null;
  }
}

function expireSession() {
  tokens.clearTokens();
  sessionExpiredHandler();
}

// ---------------------------------------------------------------------------
// Refreshing the access token
// ---------------------------------------------------------------------------

/**
 * Exchanges the refresh token for new tokens.
 *
 * Returns true when it worked and false when there is no valid session.
 * Several requests can fail with 401 at the same time: they all share ONE
 * refresh. This matters because the backend rotates refresh tokens: sending
 * the same one twice would invalidate the session.
 */
export function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  const refresh = tokens.getRefreshToken();

  if (!refresh) return Promise.resolve(false);

  refreshPromise = (async () => {
    try {
      const response = await send("/auth/token/refresh/", {
        method: "POST",
        body: { refresh },
        auth: false,
      });

      if (response.ok) {
        const body = await readBody(response);

        if (body && typeof body.access === "string") {
          tokens.setTokens({ access: body.access, refresh: body.refresh });
          return true;
        }

        return false;
      }

      if (response.status === 400 || response.status === 401) {
        return false;
      }

      // Temporary problem (429, 5xx): keep the session, report the error.
      throw toApiError(response, await readBody(response));
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function apiRequest(path, options = {}) {
  const auth = options.auth !== false;

  // After a page reload there is no access token yet, only the refresh one.
  if (auth && !tokens.getAccessToken() && tokens.getRefreshToken()) {
    if (!(await refreshAccessToken())) {
      expireSession();
      throw new ApiError({
        status: 401,
        code: "session_expired",
        message: "Tu sesión expiró. Inicia sesión de nuevo.",
      });
    }
  }

  let response = await send(path, options);

  if (response.status === 401 && auth) {
    // The access token expired: refresh once and repeat the request once.
    const refreshed = await refreshAccessToken();

    if (refreshed) {
      response = await send(path, options);
    }

    if (!refreshed || response.status === 401) {
      expireSession();
      throw new ApiError({
        status: 401,
        code: "session_expired",
        message: "Tu sesión expiró. Inicia sesión de nuevo.",
      });
    }
  }

  const body = await readBody(response);

  if (!response.ok) {
    throw toApiError(response, body);
  }

  return body;
}

export const api = {
  get: (path, options = {}) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: "POST", body }),
};
