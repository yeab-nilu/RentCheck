import test from "node:test";
import assert from "node:assert/strict";
import { loginUrlFor, safeNextPath } from "../src/lib/loginRedirect.js";

test("after login, people return to the page they were headed to", () => {
  assert.equal(safeNextPath("/properties"), "/properties");
  assert.equal(safeNextPath("/tenant/saved"), "/tenant/saved");
  assert.equal(loginUrlFor("/properties"), "/login?next=%2Fproperties");
});

test("unsafe or looping next paths fall back to the dashboard", () => {
  assert.equal(safeNextPath("https://evil.example"), "/dashboard");
  assert.equal(safeNextPath("//evil.example"), "/dashboard");
  assert.equal(safeNextPath("/\\evil.example"), "/dashboard");
  assert.equal(safeNextPath("/login"), "/dashboard");
  assert.equal(safeNextPath("/"), "/dashboard");
  assert.equal(safeNextPath(null), "/dashboard");
  assert.equal(loginUrlFor("/login"), "/login");
});
