import assert from "node:assert/strict";
import test from "node:test";

import { parseSmsTransaction } from "./parser";

test("parses a debit SMS into a reviewable transaction", () => {
  assert.deepEqual(
    parseSmsTransaction("INR 1,250.50 debited from your account at Fresh Mart"),
    {
      amountCents: 125050,
      type: "DEBIT",
      merchant: "Fresh Mart",
      description: "Transaction at Fresh Mart",
    },
  );
});

test("parses credits and ignores ambiguous or non-transaction messages", () => {
  assert.equal(
    parseSmsTransaction("Rs. 500 credited to your account")?.type,
    "CREDIT",
  );
  assert.equal(parseSmsTransaction("Your OTP is 123456 for INR 250"), null);
  assert.equal(parseSmsTransaction("INR 100 transaction alert"), null);
});
