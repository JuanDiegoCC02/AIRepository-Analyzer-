import { ApiError } from "./apiClient.js";

export const JOB_STATUS = Object.freeze({
  QUEUED: "queued",
  RUNNING: "running",
  SUCCEEDED: "succeeded",
  FAILED: "failed",
});

export const MAX_POLL_FAILURES = 5;

const KNOWN = new Set(Object.values(JOB_STATUS));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORAGE_PREFIX = "ara.job.";

export const isUuid = (value) => typeof value === "string" && UUID.test(value);

export const isFinished = (status) => status === JOB_STATUS.SUCCEEDED || status === JOB_STATUS.FAILED;

export function pollDelay(attempt) {
  const n = Number.isInteger(attempt) && attempt > 0 ? attempt : 0;

  return Math.min(5000, 2000 + n * 250);
}

export function normalizeJob(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!isUuid(raw.id) || !KNOWN.has(raw.status)) return null;

  const position = Number.isInteger(raw.queue_position) && raw.queue_position > 0 ? raw.queue_position : null;

  return {
    id: raw.id,
    kind: raw.kind === "compare" ? "compare" : "analyze",
    status: raw.status,
    queuePosition: position,
    result: raw.status === JOB_STATUS.SUCCEEDED ? raw.result ?? null : null,
    error: raw.status === JOB_STATUS.FAILED && raw.error && typeof raw.error === "object" ? raw.error : null,
  };
}

const FALLBACK_ERROR = "El análisis no se pudo completar. Inténtalo de nuevo.";

export function jobError(job) {
  const data = job?.error ?? {};
  const retry = Number.isInteger(data.retry_after_seconds) && data.retry_after_seconds > 0 ? data.retry_after_seconds : null;
  const details = typeof data.repository_url === "string" ? { repositoryUrl: data.repository_url } : {};

  return new ApiError({
    status: Number.isInteger(data.status) ? data.status : 500,
    code: typeof data.code === "string" ? data.code : "analysis_failed",
    message: typeof data.message === "string" ? data.message.slice(0, 300) : FALLBACK_ERROR,
    retryAfter: retry,
    details,
  });
}


function storage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function rememberJob(kind, id) {
  if (!isUuid(id)) return;

  try {
    storage()?.setItem(STORAGE_PREFIX + kind, id);
  } catch {
  }
}

export function recallJob(kind) {
  try {
    const value = storage()?.getItem(STORAGE_PREFIX + kind);

    return isUuid(value) ? value : null;
  } catch {
    return null;
  }
}

export function forgetJob(kind) {
  try {
    storage()?.removeItem(STORAGE_PREFIX + kind);
  } catch {
    // Nothing to do.
  }
}
