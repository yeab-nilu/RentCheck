import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../database/008_tenant_reports_and_admin_investigation.sql", import.meta.url), "utf8");

test("Phase 5 creates report, evidence, and activity tables", () => {
  assert.match(sql, /create table public\.property_reports/i);
  assert.match(sql, /create table public\.property_report_evidence/i);
  assert.match(sql, /create table public\.property_report_activity/i);
});

test("tenant report submission checks tenant role and validates description", () => {
  assert.match(sql, /public\.has_role\('tenant'\)/i);
  assert.match(sql, /char_length\(btrim\(coalesce\(p_description/i);
  assert.match(sql, /create or replace function public\.submit_property_report/i);
});

test("admin review is restricted to admins and uses controlled statuses", () => {
  assert.match(sql, /not public\.has_role\('admin'\)/i);
  assert.match(sql, /'in_review','resolved','rejected'/i);
  assert.match(sql, /create or replace function public\.admin_review_property_report/i);
});

test("evidence storage is private and has upload/read policies", () => {
  assert.match(sql, /values \('report-evidence','report-evidence',false/i);
  assert.match(sql, /Tenant uploads evidence for own report/i);
  assert.match(sql, /Reporters and admins can read report evidence files/i);
});
