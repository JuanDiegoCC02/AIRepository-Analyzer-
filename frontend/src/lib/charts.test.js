import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { chartValue, gridPoints, languageSegments, polarPoint, radarPoints, ringDash } from "./charts.js";

describe("charts", () => {
  it("cleans values", () => {
    assert.equal(chartValue(50), 50);
    assert.equal(chartValue(150), 100);
    assert.equal(chartValue(-3), 0);
    for (const bad of [null, undefined, "7", NaN, Infinity]) assert.equal(chartValue(bad), 0);
  });

  it("puts the first axis at the top", () => {
    const top = polarPoint(100, 50, 0, 6);

    assert.ok(Math.abs(top.x - 100) < 1e-9);
    assert.ok(Math.abs(top.y - 50) < 1e-9);
  });

  it("draws one vertex per value and never leaves the circle", () => {
    const points = radarPoints([100, 100, 100, 100, 100, 100], 100, 80).split(" ");

    assert.equal(points.length, 6);

    for (const pair of points) {
      const [x, y] = pair.split(",").map(Number);
      assert.ok(Math.hypot(x - 100, y - 100) <= 80.01);
    }

    // Bad values collapse to the center instead of breaking the chart.
    assert.equal(radarPoints([null, "x"], 10, 5), "10,10 10,10");
  });

  it("builds grid rings", () => {
    assert.equal(gridPoints(100, 6, 100, 80), radarPoints([100, 100, 100, 100, 100, 100], 100, 80));
  });

  it("fills the ring proportionally", () => {
    const [filled, whole] = ringDash(50, 10).split(" ").map(Number);

    assert.ok(Math.abs(filled * 2 - whole) < 0.02);
    assert.equal(ringDash(0, 10).split(" ")[0], "0");
    assert.equal(ringDash(500, 10).split(" ")[0], ringDash(100, 10).split(" ")[0]);
  });

  it("groups small languages and always adds up to 100", () => {
    const languages = [
      { language: "A", percentage: 40 },
      { language: "B", percentage: 30 },
      { language: "C", percentage: 10 },
      { language: "D", percentage: 8 },
      { language: "E", percentage: 6 },
      { language: "F", percentage: 3 },
      { language: "G", percentage: 2 },
      { language: "H", percentage: 1 },
    ];
    const segments = languageSegments(languages, 6);

    assert.equal(segments.length, 7);
    assert.equal(segments.at(-1).name, "Otros");
    assert.ok(Math.abs(segments.reduce((sum, s) => sum + s.percent, 0) - 100) < 0.1);
  });

  it("ignores invalid language data", () => {
    assert.deepEqual(languageSegments(null), []);
    assert.deepEqual(languageSegments([{ language: 5, percentage: 3 }, { language: "X", percentage: -2 }, null]), []);
  });
});
