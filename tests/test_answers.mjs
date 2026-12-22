// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {numericAnswer, numericFields} from "../src/ui/static/answers.js";

test("an empty answer never becomes zero, but a declared zero is preserved", () => {
  for (const name of Object.keys(numericFields)) {
    for (const text of ["", "   "]) {
      const result = numericAnswer(name, text);
      assert.equal(result.value, undefined);
      assert.match(result.error, /number/);
    }
    if (name !== "household_size") assert.deepEqual(numericAnswer(name, "0"), {value: 0});
  }
});

test("numeric text respects integer, decimal and inclusive range rules", () => {
  for (const name of ["age", "household_size", "years_since_last_tatt_device"]) {
    assert.match(numericAnswer(name, "2.5").error, /whole number/);
    assert.equal(numericAnswer(name, " 2 ").value, 2);
  }
  assert.match(numericAnswer("household_size", "0").error, /1 or more/);
  assert.equal(numericAnswer("household_size", "1").value, 1);
  assert.equal(numericAnswer("annual_income_ttd", "6000.50").value, 6000.5);
  assert.equal(numericAnswer("years_residing_in_tt", ".5").value, 0.5);
  assert.equal(numericAnswer("months_abroad_last_3_years", "36").value, 36);
  assert.match(numericAnswer("months_abroad_last_3_years", "36.1").error, /36 or less/);
});

test("partial, negative and unrepresentable answers cannot be submitted", () => {
  for (const name of Object.keys(numericFields)) {
    for (const text of ["-1", "4 years", "0x12", ".", "1.2.3", "NaN", "Infinity", "9".repeat(400)]) {
      assert.ok(numericAnswer(name, text).error, name + " accepted " + text);
    }
  }
});
