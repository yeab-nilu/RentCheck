import test from "node:test";
import assert from "node:assert/strict";
import { validatePropertyForm as check, validatePhotoFile } from "../src/lib/validatePropertyForm.js";

const good = {
  title: "Two bedroom apartment", description: "Bright apartment with parking and water tank.",
  propertyType: "apartment", city: "Addis Ababa", neighborhood: "Bole",
  monthlyRent: "25000", bedrooms: "2", bathrooms: "1", sizeSqm: "", furnished: false,
};

test("accepts a complete form with 3 photos", () => assert.equal(check(good, 3), ""));
test("needs 3 to 10 photos", () => {
  assert.match(check(good, 2), /at least 3 photos/);
  assert.match(check(good, 11), /at most 10 photos/);
});
test("rejects bad text fields", () => {
  assert.match(check({ ...good, title: "Hi" }, 3), /title/);
  assert.match(check({ ...good, propertyType: "" }, 3), /property type/);
  assert.match(check({ ...good, neighborhood: "" }, 3), /neighborhood/);
  assert.match(check({ ...good, description: "short" }, 3), /20 characters/);
});
test("rejects bad numbers", () => {
  assert.match(check({ ...good, monthlyRent: "" }, 3), /monthly rent/);
  assert.match(check({ ...good, monthlyRent: "0" }, 3), /monthly rent/);
  assert.match(check({ ...good, monthlyRent: "abc" }, 3), /monthly rent/);
  assert.match(check({ ...good, bedrooms: "2.5" }, 3), /Bedrooms/);
  assert.match(check({ ...good, bedrooms: "" }, 3), /Bedrooms/);
  assert.match(check({ ...good, bathrooms: "-1" }, 3), /Bathrooms/);
  assert.match(check({ ...good, sizeSqm: "2" }, 3), /Size/);
});
test("zero bedrooms is allowed (studio or single room)", () => assert.equal(check({ ...good, bedrooms: "0" }, 3), ""));
test("size may be left empty or filled", () => assert.equal(check({ ...good, sizeSqm: "85" }, 3), ""));

test("photo files: only images, not too big", () => {
  assert.equal(validatePhotoFile({ name: "a.jpg", type: "image/jpeg", size: 3e6 }), "");
  assert.match(validatePhotoFile({ name: "a.pdf", type: "application/pdf", size: 1e3 }), /only JPG, PNG or WebP/);
  assert.match(validatePhotoFile({ name: "big.jpg", type: "image/jpeg", size: 16 * 1024 * 1024 }), /bigger than 15 MB/);
});
