import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import * as tokens from "./tokenStore.js";

function fakeStorage() {
  const data = new Map();

  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    dump: () => Object.fromEntries(data),
  };
}

describe("tokenStore", () => {
  beforeEach(() => {
    globalThis.sessionStorage = fakeStorage();
    tokens.clearTokens();
  });

  it("keeps the access token only in memory", () => {
    tokens.setTokens({ access: "A", refresh: "R" });

    assert.equal(tokens.getAccessToken(), "A");
    assert.equal(tokens.getRefreshToken(), "R");
    // The access token never reaches the storage.
    assert.deepEqual(Object.values(globalThis.sessionStorage.dump()), ["R"]);
  });

  it("keeps the refresh token when a response has none", () => {
    tokens.setTokens({ access: "A", refresh: "R" });
    tokens.setTokens({ access: "A2" });

    assert.equal(tokens.getAccessToken(), "A2");
    assert.equal(tokens.getRefreshToken(), "R");
  });

  it("clears everything", () => {
    tokens.setTokens({ access: "A", refresh: "R" });
    tokens.clearTokens();

    assert.equal(tokens.getAccessToken(), null);
    assert.equal(tokens.getRefreshToken(), null);
    assert.deepEqual(globalThis.sessionStorage.dump(), {});
  });

  it("ignores invalid tokens", () => {
    tokens.setTokens({ access: 123, refresh: "" });

    assert.equal(tokens.getAccessToken(), null);
    assert.equal(tokens.getRefreshToken(), null);
  });

  it("survives a broken storage", () => {
    globalThis.sessionStorage = {
      getItem() { throw new Error("blocked"); },
      setItem() { throw new Error("blocked"); },
      removeItem() { throw new Error("blocked"); },
    };

    assert.doesNotThrow(() => tokens.setTokens({ access: "A", refresh: "R" }));
    assert.equal(tokens.getAccessToken(), "A");
    assert.equal(tokens.getRefreshToken(), null);
    assert.doesNotThrow(() => tokens.clearTokens());
  });

  it("works without any storage", () => {
    delete globalThis.sessionStorage;

    assert.doesNotThrow(() => tokens.setTokens({ access: "A", refresh: "R" }));
    assert.equal(tokens.getRefreshToken(), null);
  });
});
