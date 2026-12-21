// Where the JWT tokens live.
//
// - The access token (15 minutes) is kept ONLY in memory: a variable of this
//   module. It disappears when the page is reloaded.
// - The refresh token (1 day) is kept in sessionStorage so a reload does not
//   close the session. sessionStorage is cleared when the tab is closed and is
//   not shared between tabs.
//
// Trade-off: any script running on the page (XSS) could read sessionStorage.
// That is why the app never renders GitHub text as HTML (see README). The
// stricter alternative is an HttpOnly cookie, which needs backend changes.

const REFRESH_KEY = "ara.refresh";

let accessToken = null;

function storage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    // Access to the storage can throw (blocked cookies, private mode).
    return null;
  }
}

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = typeof token === "string" && token ? token : null;
}

export function getRefreshToken() {
  try {
    return storage()?.getItem(REFRESH_KEY) ?? null;
  } catch {
    return null;
  }
}

export function setRefreshToken(token) {
  try {
    const store = storage();

    if (!store) return;

    if (typeof token === "string" && token) {
      store.setItem(REFRESH_KEY, token);
    } else {
      store.removeItem(REFRESH_KEY);
    }
  } catch {
    // Without storage the session simply ends on reload.
  }
}

export function setTokens({ access, refresh }) {
  setAccessToken(access);

  if (refresh !== undefined) {
    setRefreshToken(refresh);
  }
}

export function clearTokens() {
  accessToken = null;
  setRefreshToken(null);
}
