import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { passwordStrength } from "./password.js";

describe("passwordStrength", () => {
  it("rates from 0 to 4", () => {
    assert.equal(passwordStrength("").score, 0);
    assert.equal(passwordStrength(null).score, 0);
    assert.ok(passwordStrength("abc").score <= 1);
    assert.equal(passwordStrength("aaaaaaaaaaaaaaaa").score, 1);
    assert.equal(passwordStrength("Str0ng-Pass-9271!").score, 4);
  });

  it("always gives a label for a non-empty password", () => {
    for (const value of ["a", "abcdefghij", "Abcdefghij1!", "Str0ng-Pass-9271!"]) {
      assert.ok(passwordStrength(value).label.length > 0);
    }
  });
});
