import test from "node:test";
import assert from "node:assert/strict";
import { validateOnboardingForm as check } from "../src/lib/validateOnboardingForm.js";

const good = { fullName: "Alem Tadesse", wantsTenant: true, wantsAdvertiser: false, advertiserType: "", businessName: "" };

test("accepts a valid tenant form", () => assert.equal(check(good), ""));
test("rejects a missing or short name", () => {
  assert.match(check({ ...good, fullName: "" }), /full name/);
  assert.match(check({ ...good, fullName: " A " }), /full name/);
});
test("requires at least one role", () => assert.match(check({ ...good, wantsTenant: false }), /Choose how/));
test("advertisers must choose owner or agent", () => {
  assert.match(check({ ...good, wantsTenant: false, wantsAdvertiser: true }), /owner or an agent/);
  assert.equal(check({ ...good, wantsTenant: false, wantsAdvertiser: true, advertiserType: "agent" }), "");
});
test("a very long business name is rejected", () => {
  assert.match(check({ ...good, wantsAdvertiser: true, advertiserType: "owner", businessName: "x".repeat(101) }), /too long/);
});
