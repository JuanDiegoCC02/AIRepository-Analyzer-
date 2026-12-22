import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { ApiError } from "./apiClient.js";
import { forgetJob, isFinished, isUuid, jobError, normalizeJob, pollDelay, recallJob, rememberJob } from "./jobs.js";

const ID = "6f1c2a3e-1b2c-4d5e-8f90-a1b2c3d4e5f6";

describe("pollDelay", () => {
  it("starts at 2 s, grows and never passes 5 s", () => {
    assert.equal(pollDelay(0), 2000);
    assert.ok(pollDelay(3) > pollDelay(1));
    assert.equal(pollDelay(100), 5000);
  });

  it("tolerates bad input", () => {
    for (const value of [-1, NaN, undefined, "x", 1.5]) assert.equal(pollDelay(value), 2000);
  });
});

describe("normalizeJob", () => {
  it("accepts a valid job", () => {
    const job = normalizeJob({ id: ID, kind: "compare", status: "queued", queue_position: 2 });

    assert.deepEqual(job, { id: ID, kind: "compare", status: "queued", queuePosition: 2, result: null, error: null });
  });

  it("keeps the result only when it succeeded and the error only when it failed", () => {
    assert.deepEqual(normalizeJob({ id: ID, status: "running", result: { a: 1 }, error: { code: "x" } }).result, null);
    assert.deepEqual(normalizeJob({ id: ID, status: "succeeded", result: { a: 1 } }).result, { a: 1 });
    assert.equal(normalizeJob({ id: ID, status: "failed", error: { code: "x" } }).error.code, "x");
  });

  it("rejects anything that is not a job", () => {
    for (const value of [null, undefined, "x", [], {}, { id: "nope", status: "queued" }, { id: ID, status: "hacked" }]) {
      assert.equal(normalizeJob(value), null);
    }
  });

  it("ignores bad queue positions", () => {
    for (const value of [0, -1, "2", 1.5]) assert.equal(normalizeJob({ id: ID, status: "queued", queue_position: value }).queuePosition, null);
  });
});

describe("isFinished / isUuid", () => {
  it("knows the final states", () => {
    assert.equal(isFinished("succeeded"), true);
    assert.equal(isFinished("failed"), true);
    assert.equal(isFinished("queued"), false);
    assert.equal(isFinished("running"), false);
  });

  it("validates ids", () => {
    assert.equal(isUuid(ID), true);
    assert.equal(isUuid("../../etc/passwd"), false);
    assert.equal(isUuid(123), false);
  });
});

describe("jobError", () => {
  it("builds an ApiError from the saved error", () => {
    const error = jobError({ error: { code: "github_rate_limit_exceeded", message: "Wait", status: 503, retry_after_seconds: 30, repository_url: "https://github.com/a/b" } });

    assert.ok(error instanceof ApiError);
    assert.equal(error.code, "github_rate_limit_exceeded");
    assert.equal(error.status, 503);
    assert.equal(error.retryAfter, 30);
    assert.equal(error.details.repositoryUrl, "https://github.com/a/b");
  });

  it("falls back to a safe message", () => {
    const error = jobError({ error: null });

    assert.equal(error.code, "analysis_failed");
    assert.ok(error.message.length > 0);
  });

  it("clips very long messages", () => {
    assert.equal(jobError({ error: { message: "x".repeat(1000) } }).message.length, 300);
  });
});

describe("remembered job", () => {
  const store = new Map();

  globalThis.sessionStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };

  afterEach(() => store.clear());

  it("saves, reads and forgets a job id per kind", () => {
    rememberJob("analyze", ID);
    assert.equal(recallJob("analyze"), ID);
    assert.equal(recallJob("compare"), null);
    forgetJob("analyze");
    assert.equal(recallJob("analyze"), null);
  });

  it("never stores or returns something that is not a UUID", () => {
    rememberJob("analyze", "<script>");
    assert.equal(recallJob("analyze"), null);

    store.set("ara.job.analyze", "<script>");
    assert.equal(recallJob("analyze"), null);
  });
});
