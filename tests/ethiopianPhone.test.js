import test from "node:test";
import assert from "node:assert/strict";
import { normalizeEthiopianPhone as n } from "../src/lib/ethiopianPhone.js";

test("accepts the common ways of typing a number", () => {
  for (const x of ["0911234567", "911234567", "+251911234567", "251911234567", "00251911234567", "091 123 4567", "0911-234-567"]) {
    assert.equal(n(x), "+251911234567", x);
  }
});

test("accepts Safaricom Ethiopia numbers starting with 7", () => {
  assert.equal(n("0711234567"), "+251711234567");
});

test("rejects invalid numbers", () => {
  for (const x of ["", "abc", "0811234567", "091123456", "09112345678", "+254711234567", null, undefined, 911234567]) {
    assert.equal(n(x), null, String(x));
  }
});
