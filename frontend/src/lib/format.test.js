import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cleanScore, formatDate, formatNumber, levelLabel, scoreTone, text, toList, trendLabel } from "./format.js";

describe("scores", () => {
  it("cleans scores", () => {
    assert.equal(cleanScore(74.6), 75);
    assert.equal(cleanScore(0), 0);
    assert.equal(cleanScore(150), 100);
    assert.equal(cleanScore(-5), 0);

    for (const bad of [null, undefined, "80", NaN, Infinity, true, {}]) {
      assert.equal(cleanScore(bad), null);
    }
  });

  it("uses the same bands as the backend", () => {
    assert.equal(scoreTone(80), "good");
    assert.equal(scoreTone(79), "fair");
    assert.equal(scoreTone(60), "fair");
    assert.equal(scoreTone(59), "poor");
    assert.equal(scoreTone(null), "none");
  });
});

describe("labels", () => {
  it("translates known levels and keeps unknown ones as text", () => {
    assert.equal(levelLabel("Excellent"), "Excelente");
    assert.equal(levelLabel("Needs Improvement"), "Necesita mejoras");
    assert.equal(levelLabel("Something new"), "Something new");
    assert.equal(levelLabel(null), "");
    assert.equal(trendLabel("Improving"), "Mejorando");
    assert.equal(trendLabel("Hacked"), "");
  });
});

describe("helpers", () => {
  it("text only returns strings", () => {
    assert.equal(text("hi"), "hi");
    assert.equal(text(5), "");
    assert.equal(text(null), "");
    assert.equal(text({}), "");
  });

  it("formats numbers and dates safely", () => {
    assert.equal(formatNumber(null), "—");
    assert.equal(formatNumber("5"), "—");
    assert.ok(formatNumber(1234567).length > 3);
    assert.equal(formatDate("garbage"), "—");
    assert.equal(formatDate(null), "—");
    assert.notEqual(formatDate("2026-12-01T10:00:00Z"), "—");
  });

  it("toList handles lists and text", () => {
    assert.deepEqual(toList(["a", " b "]), ["a", "b"]);
    assert.deepEqual(toList("- one\n* two\n3. three\n\n"), ["one", "two", "three"]);
    assert.deepEqual(toList(["ok", 5, null, ""]), ["ok"]);
    assert.deepEqual(toList(null), []);
    assert.deepEqual(toList(42), []);
  });
});
