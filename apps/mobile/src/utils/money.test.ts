import assert from "node:assert/strict";
import test from "node:test";

import { formatMoney, parseMoneyToCents } from "./money";

test("parses rupee amounts into integer paise", () => {
  const cases: [string, number][] = [
    ["1", 100],
    ["1.5", 150],
    ["1.05", 105],
    ["1,250.75", 125_075],
  ];

  for (const [input, expected] of cases) {
    assert.equal(parseMoneyToCents(input), expected);
  }
});

test("rejects invalid, zero, and unsafe money values", () => {
  for (const input of ["", "0", "-1", "1.234", "abc", "90071992547409.92"]) {
    assert.equal(
      parseMoneyToCents(input),
      null,
      `expected "${input}" to be rejected`,
    );
  }
});

test("formats fractional rupees without rounding paise away", () => {
  assert.equal(formatMoney(12345), "₹123.45");
  assert.equal(formatMoney(12300), "₹123");
});
