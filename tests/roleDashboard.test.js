import test from "node:test";
import assert from "node:assert/strict";
import { dashboardPathFor } from "../src/lib/roleDashboard.js";

test("back goes to the dashboard of the role logged in as", () => {
  assert.equal(dashboardPathFor({ roles: ["tenant"] }), "/tenant/dashboard");
  assert.equal(dashboardPathFor({ roles: ["advertiser"] }), "/dashboard");
  assert.equal(dashboardPathFor({ roles: ["admin"] }), "/admin/dashboard");
});

test("with several roles, the workspace last used wins", () => {
  assert.equal(
    dashboardPathFor({ roles: ["tenant", "advertiser"], preferredRole: "tenant" }),
    "/tenant/dashboard"
  );
  assert.equal(
    dashboardPathFor({ roles: ["tenant", "advertiser"], preferredRole: "advertiser" }),
    "/dashboard"
  );
  assert.equal(dashboardPathFor(null), "/dashboard");
});
