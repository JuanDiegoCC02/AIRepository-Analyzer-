import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isSafeAvatarUrl,
  isSafeGithubUrl,
  normalizeRepositoryUrl,
  validateComparisonUrls,
  validateRepositoryUrl,
} from "./validation.js";

describe("normalizeRepositoryUrl", () => {
  it("accepts GitHub repository URLs and cleans them", () => {
    assert.equal(normalizeRepositoryUrl("https://github.com/facebook/react"), "https://github.com/facebook/react");
    assert.equal(normalizeRepositoryUrl("  https://github.com/facebook/react/  "), "https://github.com/facebook/react");
    assert.equal(normalizeRepositoryUrl("https://www.github.com/a/b"), "https://www.github.com/a/b");
  });

  it("rejects everything else", () => {
    for (const value of [
      "",
      "   ",
      null,
      undefined,
      42,
      "http://github.com/a/b",
      "https://gitlab.com/a/b",
      "https://github.com/a",
      "https://github.com/a/b/c",
      "https://github.com/a/b?x=1",
      "https://github.com/a/b#frag",
      "https://user:pass@github.com/a/b",
      "https://github.com/../b",
      "https://github.com/a/..",
      "https://github.com/a b/c",
      "https://evil.com/https://github.com/a/b",
      "javascript:alert(1)",
    ]) {
      assert.equal(normalizeRepositoryUrl(value), null, String(value));
    }
  });
});

describe("validateRepositoryUrl", () => {
  it("returns null for valid URLs and a message otherwise", () => {
    assert.equal(validateRepositoryUrl("https://github.com/a/b"), null);
    assert.match(validateRepositoryUrl(""), /Escribe/);
    assert.match(validateRepositoryUrl("nope"), /github\.com/);
  });
});

describe("validateComparisonUrls", () => {
  it("accepts 2 to 4 different repositories", () => {
    for (const count of [2, 3, 4]) {
      const inputs = Array.from({ length: count }, (_, i) => `https://github.com/a/r${i}`);
      const result = validateComparisonUrls(inputs);

      assert.equal(result.error, null);
      assert.deepEqual(result.urls, inputs);
    }
  });

  it("rejects the wrong number of repositories", () => {
    assert.ok(validateComparisonUrls(["https://github.com/a/b"]).error);
    assert.ok(
      validateComparisonUrls(Array.from({ length: 5 }, (_, i) => `https://github.com/a/r${i}`)).error,
    );
    assert.ok(validateComparisonUrls(null).error);
  });

  it("says which repository is wrong", () => {
    const result = validateComparisonUrls(["https://github.com/a/b", "http://github.com/a/c"]);

    assert.match(result.error, /^Repositorio 2:/);
    assert.deepEqual(result.urls, []);
  });

  it("rejects duplicates ignoring case and www", () => {
    const result = validateComparisonUrls([
      "https://github.com/Owner/Repo",
      "https://www.github.com/owner/repo/",
    ]);

    assert.match(result.error, /distintos/);
  });
});

describe("isSafeGithubUrl", () => {
  it("only accepts https GitHub links", () => {
    assert.equal(isSafeGithubUrl("https://github.com/a/b"), true);
    assert.equal(isSafeGithubUrl("https://www.github.com/a/b"), true);

    for (const value of [
      "javascript:alert(1)",
      "data:text/html,<script>",
      "http://github.com/a/b",
      "https://github.com.evil.com/a/b",
      "https://evil.com/github.com",
      "//github.com/a/b",
      "",
      null,
      {},
    ]) {
      assert.equal(isSafeGithubUrl(value), false, String(value));
    }
  });
});

describe("isSafeAvatarUrl", () => {
  it("only accepts GitHub's avatar host over https", () => {
    assert.equal(isSafeAvatarUrl("https://avatars.githubusercontent.com/u/1?v=4"), true);

    for (const value of [
      "http://avatars.githubusercontent.com/u/1",
      "https://avatars.githubusercontent.com.evil.com/u/1",
      "https://evil.com/avatars.githubusercontent.com",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "",
      null,
      42,
    ]) {
      assert.equal(isSafeAvatarUrl(value), false, String(value));
    }
  });
});
