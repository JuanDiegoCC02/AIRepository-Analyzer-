import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { ApiError, api, apiRequest, refreshAccessToken, setSessionExpiredHandler } from "./apiClient.js";
import * as tokens from "./tokenStore.js";

const BASE = "http://127.0.0.1:8000/api";

function json(body, status = 200, headers = {}) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/** Replaces fetch with a function that answers from a queue of handlers. */
function mockFetch(...handlers) {
  const calls = [];

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    const handler = handlers.shift();

    if (!handler) throw new Error(`Unexpected request to ${url}`);

    return typeof handler === "function" ? handler(url, init) : handler;
  };

  return calls;
}

function fakeStorage() {
  const data = new Map();

  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

let expired;

beforeEach(() => {
  globalThis.sessionStorage = fakeStorage();
  tokens.clearTokens();
  expired = 0;
  setSessionExpiredHandler(() => {
    expired += 1;
  });
});

describe("requests", () => {
  it("sends the access token only to the API and builds the query", async () => {
    tokens.setTokens({ access: "ACCESS" });
    const calls = mockFetch(json({ ok: true }));

    const data = await api.get("/repositories/", { params: { limit: 10, offset: 0, skip: undefined } });

    assert.deepEqual(data, { ok: true });
    assert.equal(calls[0].url, `${BASE}/repositories/?limit=10&offset=0`);
    assert.equal(calls[0].init.headers.Authorization, "Bearer ACCESS");
  });

  it("does not send the token when auth is off", async () => {
    tokens.setTokens({ access: "ACCESS" });
    const calls = mockFetch(json({ access: "x" }));

    await api.post("/auth/token/", { username: "a", password: "b" }, { auth: false });

    assert.equal(calls[0].init.headers.Authorization, undefined);
    assert.equal(calls[0].init.body, JSON.stringify({ username: "a", password: "b" }));
  });

  it("refuses paths that could send the token elsewhere", async () => {
    mockFetch();

    for (const path of ["https://evil.com/x", "//evil.com/x", "repositories/", 5, null]) {
      await assert.rejects(api.get(path), (error) => error.code === "invalid_path");
    }
  });

  it("returns null for 204 answers", async () => {
    tokens.setTokens({ access: "A" });
    mockFetch(new Response(null, { status: 204 }));

    assert.equal(await api.post("/auth/logout/", { refresh: "R" }), null);
  });
});

describe("errors", () => {
  it("reads the error shape of this API", async () => {
    tokens.setTokens({ access: "A" });
    mockFetch(
      json(
        { error: { code: "github_repository_not_found", message: "Not found.", repository_url: "https://github.com/a/b" } },
        404,
      ),
    );

    await assert.rejects(api.get("/x/"), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 404);
      assert.equal(error.code, "github_repository_not_found");
      assert.equal(error.message, "Not found.");
      assert.equal(error.details.repositoryUrl, "https://github.com/a/b");
      return true;
    });
  });

  it("reads Retry-After from the header or from the body", async () => {
    tokens.setTokens({ access: "A" });
    mockFetch(
      json({ detail: "throttled" }, 429, { "Retry-After": "42" }),
      json({ error: { code: "github_rate_limit_exceeded", message: "m", retry_after_seconds: 7 } }, 503),
      json({ detail: "throttled" }, 429, { "Retry-After": "abc" }),
    );

    await assert.rejects(api.get("/x/"), (e) => e.status === 429 && e.retryAfter === 42 && e.code === "throttled");
    await assert.rejects(api.get("/x/"), (e) => e.status === 503 && e.retryAfter === 7);
    await assert.rejects(api.get("/x/"), (e) => e.retryAfter === null);
  });

  it("flattens validation errors by field", async () => {
    mockFetch(
      json({ username: ["Taken."], password: ["Too short.", "Too common."], repository_urls: { 0: ["Bad."] } }, 400),
    );

    await assert.rejects(api.post("/auth/register/", {}, { auth: false }), (error) => {
      assert.equal(error.code, "validation_error");
      assert.deepEqual(error.fields.username, ["Taken."]);
      assert.deepEqual(error.fields.password, ["Too short.", "Too common."]);
      assert.deepEqual(error.fields.repository_urls, ["Bad."]);
      assert.equal(error.message, "Taken.");
      return true;
    });
  });

  it("uses a safe message for failed logins", async () => {
    mockFetch(json({ detail: "No active account found with the given credentials" }, 401));

    await assert.rejects(api.post("/auth/token/", {}, { auth: false }), (error) => {
      assert.equal(error.status, 401);
      assert.match(error.message, /Credenciales/);
      assert.equal(expired, 0);
      return true;
    });
  });

  it("limits the length of server messages", async () => {
    tokens.setTokens({ access: "A" });
    mockFetch(json({ error: { code: "x", message: "m".repeat(5000) } }, 400));

    await assert.rejects(api.get("/x/"), (error) => error.message.length === 300);
  });

  it("handles bodies that are not JSON", async () => {
    tokens.setTokens({ access: "A" });
    mockFetch(new Response("<html>Bad gateway</html>", { status: 502 }));

    await assert.rejects(api.get("/x/"), (error) => {
      assert.equal(error.status, 502);
      assert.doesNotMatch(error.message, /html/i);
      return true;
    });
  });

  it("reports network failures", async () => {
    tokens.setTokens({ access: "A" });
    mockFetch(() => {
      throw new TypeError("fetch failed");
    });

    await assert.rejects(api.get("/x/"), (error) => error.code === "network");
  });

  it("reports timeouts and cancellations differently", async () => {
    tokens.setTokens({ access: "A" });
    const hang = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });

    mockFetch(hang, hang);

    await assert.rejects(apiRequest("/x/", { timeoutMs: 20 }), (error) => error.code === "timeout");

    const controller = new AbortController();
    const pending = apiRequest("/x/", { signal: controller.signal });
    controller.abort();

    await assert.rejects(pending, (error) => error.code === "aborted");
  });
});

describe("refreshing the session", () => {
  it("refreshes once and repeats the request when the access token expired", async () => {
    tokens.setTokens({ access: "OLD", refresh: "R1" });
    const calls = mockFetch(
      json({ detail: "expired" }, 401),
      json({ access: "NEW", refresh: "R2" }),
      json({ data: 1 }),
    );

    assert.deepEqual(await api.get("/repositories/"), { data: 1 });

    assert.equal(calls[1].url, `${BASE}/auth/token/refresh/`);
    assert.equal(calls[1].init.body, JSON.stringify({ refresh: "R1" }));
    assert.equal(calls[2].init.headers.Authorization, "Bearer NEW");
    assert.equal(tokens.getRefreshToken(), "R2");
    assert.equal(expired, 0);
  });

  it("shares one refresh between simultaneous requests", async () => {
    tokens.setTokens({ access: "OLD", refresh: "R1" });
    let refreshCalls = 0;

    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("/auth/token/refresh/")) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return json({ access: "NEW", refresh: "R2" });
      }

      return init.headers.Authorization === "Bearer NEW" ? json({ ok: true }) : json({ detail: "expired" }, 401);
    };

    const results = await Promise.all([api.get("/a/"), api.get("/b/"), api.get("/c/")]);

    assert.equal(refreshCalls, 1);
    assert.equal(results.length, 3);
    assert.equal(tokens.getRefreshToken(), "R2");
  });

  it("ends the session when the refresh token is rejected", async () => {
    tokens.setTokens({ access: "OLD", refresh: "BAD" });
    mockFetch(json({ detail: "expired" }, 401), json({ detail: "invalid" }, 401));

    await assert.rejects(api.get("/x/"), (error) => error.code === "session_expired");

    assert.equal(expired, 1);
    assert.equal(tokens.getAccessToken(), null);
    assert.equal(tokens.getRefreshToken(), null);
  });

  it("ends the session when the repeated request is still unauthorized", async () => {
    tokens.setTokens({ access: "OLD", refresh: "R1" });
    mockFetch(json({}, 401), json({ access: "NEW", refresh: "R2" }), json({}, 401));

    await assert.rejects(api.get("/x/"), (error) => error.code === "session_expired");

    assert.equal(expired, 1);
  });

  it("keeps the session when the refresh fails for a temporary reason", async () => {
    tokens.setTokens({ access: "OLD", refresh: "R1" });
    mockFetch(json({}, 401), json({ detail: "throttled" }, 429, { "Retry-After": "30" }));

    await assert.rejects(api.get("/x/"), (error) => error.status === 429 && error.retryAfter === 30);

    assert.equal(expired, 0);
    assert.equal(tokens.getRefreshToken(), "R1");
  });

  it("refreshes before the first request after a page reload", async () => {
    tokens.setRefreshToken("R1"); // only the refresh token survives a reload
    const calls = mockFetch(json({ access: "NEW", refresh: "R2" }), json({ ok: true }));

    assert.deepEqual(await api.get("/repositories/"), { ok: true });

    assert.equal(calls[0].url, `${BASE}/auth/token/refresh/`);
    assert.equal(calls[1].init.headers.Authorization, "Bearer NEW");
  });

  it("does not try to refresh without a refresh token", async () => {
    assert.equal(await refreshAccessToken(), false);
  });

  it("does not refresh when a login fails", async () => {
    tokens.setTokens({ access: "A", refresh: "R" });
    const calls = mockFetch(json({ detail: "bad" }, 401));

    await assert.rejects(api.post("/auth/token/", {}, { auth: false }));

    assert.equal(calls.length, 1);
    assert.equal(expired, 0);
  });
});
