// Client-side checks. They only give quick feedback: the backend validates
// everything again and is the one that decides.

const REPOSITORY_URL = /^https:\/\/(?:www\.)?github\.com\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/;

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;

// Returns the clean URL (no spaces, no trailing slash) or null. 
export function normalizeRepositoryUrl(input) {
  if (typeof input !== "string") return null;

  const value = input.trim().replace(/\/+$/, "");
  const match = REPOSITORY_URL.exec(value);

  if (!match) return null;

  const [, owner, name] = match;

  if (owner === "." || owner === ".." || name === "." || name === "..") {
    return null;
  }

  return value;
}

// Returns an error message, or null when the URL looks valid. 
export function validateRepositoryUrl(input) {
  if (typeof input !== "string" || input.trim() === "") {
    return "Escribe la URL de un repositorio.";
  }

  if (!normalizeRepositoryUrl(input)) {
    return "Usa una URL como https://github.com/propietario/repositorio";
  }

  return null;
}

// Returns { urls, error }: the clean URLs, or the first problem found. 
export function validateComparisonUrls(inputs) {
  const values = Array.isArray(inputs) ? inputs : [];
  const urls = [];

  for (let index = 0; index < values.length; index += 1) {
    const message = validateRepositoryUrl(values[index]);

    if (message) {
      return { urls: [], error: `Repositorio ${index + 1}: ${message}` };
    }

    urls.push(normalizeRepositoryUrl(values[index]));
  }

  if (urls.length < MIN_COMPARE || urls.length > MAX_COMPARE) {
    return {
      urls: [],
      error: `Compara entre ${MIN_COMPARE} y ${MAX_COMPARE} repositorios.`,
    };
  }

  const lower = urls.map((url) => url.toLowerCase().replace("://www.", "://"));

  if (new Set(lower).size !== lower.length) {
    return { urls: [], error: "Los repositorios a comparar deben ser distintos." };
  }

  return { urls, error: null };
}

/*
  True only for https://github.com/... links. A URL that comes from the API
  is checked before being used as a link: a value such as "javascript:..."
  must never end up in an href.
 */
export function isSafeGithubUrl(value) {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);

    return url.protocol === "https:" && (url.hostname === "github.com" || url.hostname === "www.github.com");
  } catch {
    return false;
  }
}

/** Avatars only come from GitHub's own image host. */
export function isSafeAvatarUrl(value) {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);

    return url.protocol === "https:" && url.hostname === "avatars.githubusercontent.com";
  } catch {
    return false;
  }
}
