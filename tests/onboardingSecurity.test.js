// Runs migration 001 in a real Postgres (PGlite) and tries to break the security rules.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migration = readFileSync(new URL("../database/001_create_profiles_roles_and_onboarding.sql", import.meta.url), "utf8");

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";

async function freshDatabase() {
  const db = new PGlite();
  // Stand-in for what Supabase already provides
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, phone text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
  `);
  await db.exec(migration);
  await db.exec(`insert into auth.users values ('${ALICE}', '251911111111'), ('${BOB}', '251922222222')`);
  return db;
}

// Run a query as a logged-in user (or as nobody, with uid = null)
async function asUser(db, uid, sql, role = "authenticated") {
  await db.exec(`set role ${role}; set test.uid = '${uid ?? ""}'`);
  try { return await db.query(sql); }
  finally { await db.exec("reset role"); }
}

const onboard = (name, t, a, type = null, biz = null) =>
  `select public.complete_onboarding('${name}', ${t}, ${a}, ${type ? `'${type}'` : "null"}, ${biz ? `'${biz}'` : "null"})`;

test("a profile is created automatically with the phone number and a +", async () => {
  const db = await freshDatabase();
  const { rows } = await db.query(`select phone from public.profiles where id = '${ALICE}'`);
  assert.equal(rows[0].phone, "+251911111111");
});

test("onboarding as a tenant saves name and role", async () => {
  const db = await freshDatabase();
  await asUser(db, ALICE, onboard("Alem Tadesse", true, false));
  const profile = await asUser(db, ALICE, "select full_name from public.profiles");
  const roles = await asUser(db, ALICE, "select role from public.user_roles");
  assert.equal(profile.rows[0].full_name, "Alem Tadesse");
  assert.deepEqual(roles.rows.map((r) => r.role), ["tenant"]);
});

test("onboarding as both tenant and agent saves both roles and the advertiser details", async () => {
  const db = await freshDatabase();
  await asUser(db, ALICE, onboard("Alem Tadesse", true, true, "agent", "Addis Homes"));
  const roles = await asUser(db, ALICE, "select role from public.user_roles order by role");
  const adv = await asUser(db, ALICE, "select advertiser_type, business_name, verification_status from public.advertiser_profiles");
  assert.deepEqual(roles.rows.map((r) => r.role), ["advertiser", "tenant"]);
  assert.deepEqual(adv.rows[0], { advertiser_type: "agent", business_name: "Addis Homes", verification_status: "not_submitted" });
});

test("a user only sees their own rows", async () => {
  const db = await freshDatabase();
  await asUser(db, ALICE, onboard("Alem Tadesse", true, false));
  await asUser(db, BOB, onboard("Bekele Alemu", true, false));
  const seen = await asUser(db, ALICE, "select id from public.profiles");
  assert.deepEqual(seen.rows.map((r) => r.id), [ALICE]);
  const roles = await asUser(db, ALICE, "select user_id from public.user_roles");
  assert.equal(roles.rows.length, 1);
});

test("a user cannot give themselves the admin role", async () => {
  const db = await freshDatabase();
  await assert.rejects(asUser(db, ALICE, `insert into public.user_roles (user_id, role) values ('${ALICE}', 'admin')`), /permission denied/);
});

test("a user cannot change their phone number", async () => {
  const db = await freshDatabase();
  await assert.rejects(asUser(db, ALICE, "update public.profiles set phone = '+251900000000'"), /permission denied/);
});

test("a user can change their own name but not someone else's", async () => {
  const db = await freshDatabase();
  await asUser(db, ALICE, "update public.profiles set full_name = 'New Name'");
  const bobName = await db.query(`select full_name from public.profiles where id = '${BOB}'`);
  assert.equal(bobName.rows[0].full_name, null);
  const alice = await db.query(`select full_name from public.profiles where id = '${ALICE}'`);
  assert.equal(alice.rows[0].full_name, "New Name");
});

test("an advertiser cannot verify themselves", async () => {
  const db = await freshDatabase();
  await asUser(db, ALICE, onboard("Alem Tadesse", false, true, "owner"));
  await assert.rejects(asUser(db, ALICE, "update public.advertiser_profiles set verification_status = 'verified'"), /permission denied/);
});

test("running onboarding again does not reset verification status", async () => {
  const db = await freshDatabase();
  await asUser(db, ALICE, onboard("Alem Tadesse", false, true, "owner"));
  await db.exec(`update public.advertiser_profiles set verification_status = 'verified'`); // an admin did this
  await asUser(db, ALICE, onboard("Alem Tadesse", false, true, "agent"));
  const { rows } = await db.query("select advertiser_type, verification_status from public.advertiser_profiles");
  assert.deepEqual(rows[0], { advertiser_type: "agent", verification_status: "verified" });
});

test("bad input is rejected", async () => {
  const db = await freshDatabase();
  await assert.rejects(asUser(db, ALICE, onboard("A", true, false)), /Name must be/);
  await assert.rejects(asUser(db, ALICE, onboard("Alem Tadesse", false, false)), /at least one role/);
  await assert.rejects(asUser(db, ALICE, onboard("Alem Tadesse", false, true)), /owner or agent/);
  await assert.rejects(asUser(db, ALICE, onboard("Alem Tadesse", false, true, "landlord")), /owner or agent/);
});

test("someone who is not logged in cannot use the database", async () => {
  const db = await freshDatabase();
  await assert.rejects(asUser(db, null, onboard("Alem Tadesse", true, false), "anon"), /permission denied/);
  await assert.rejects(asUser(db, null, "select * from public.profiles", "anon"), /permission denied/);
  await assert.rejects(asUser(db, null, onboard("Alem Tadesse", true, false)), /logged in/);
});
